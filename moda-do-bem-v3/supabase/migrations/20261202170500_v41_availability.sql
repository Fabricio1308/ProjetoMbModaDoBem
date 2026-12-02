alter table public.points_ledger drop constraint points_ledger_source_check,
 add constraint points_ledger_source_check check(source in ('donation','redemption','migration','voucher_refund'));

create function moda_private.close_commercial_voucher(vid text,next_state text,day_key text)
returns void language plpgsql set search_path=pg_catalog,moda_private,pg_temp as $$
declare row_v v4_vouchers;
begin
 if next_state not in ('expired','cancelled') then raise invalid_parameter_value; end if;
 update v4_vouchers set status=next_state,restored=case when donor is not null then refundable else 0 end
 where id=vid and status='active' returning * into row_v;
 if not found then return; end if;
 if row_v.restored=1 then
   insert into public.points_ledger(user_id,amount,source,source_id) values(row_v.donor,row_v.points,'voucher_refund',vid::uuid);
   update public.profiles set points=points+row_v.points where id=row_v.donor;
   update v4_offer_versions set stock=stock+1 where id=row_v.version and expires_on>=day_key;
 end if;
 perform moda_private.notify(row_v.donor,'Voucher atualizado','Consulte o status do benefício.','/carteira');
end $$;
revoke all on function moda_private.close_commercial_voucher(text,text,text) from public,anon,authenticated;

create function moda_private.expire_vouchers() returns integer language plpgsql set search_path=pg_catalog,moda_private,pg_temp as $$
declare day_key text:=(now() at time zone 'America/Sao_Paulo')::date::text; ticket record; processed integer:=0;
begin
 perform pg_advisory_xact_lock(124507,4);
 for ticket in select id from v4_vouchers where status='active' and expires_on<day_key order by expires_on,id limit 500 loop
   perform moda_private.close_commercial_voucher(ticket.id,'expired',day_key);
   processed:=processed+1;
 end loop;
 return processed;
end $$;
revoke all on function moda_private.expire_vouchers() from public,anon,authenticated;
create function moda_private.accepted_offer_fee(merchant_id text,store_id text,offer_id text,today text)
returns setof moda_private.v4_fees language sql stable set search_path=pg_catalog,moda_private,pg_temp as $$
 select picked.* from (select f.* from v4_fees f where f.active=1 and f.start_on<=today and (f.end_on is null or f.end_on>=today) and (f.scope='platform' or f.scope='merchant' and f.scope_id=merchant_id or f.scope='store' and f.scope_id=store_id or f.scope='offer' and f.scope_id=offer_id) order by case f.scope when 'offer' then 1 when 'store' then 2 when 'merchant' then 3 else 4 end,f.start_on desc,f.created_at desc,f.id limit 1) picked
 where exists(select from v4_fee_acceptance a where a.merchant=merchant_id and a.fee=picked.id)
$$;
revoke all on function moda_private.accepted_offer_fee(text,text,text,text) from public,anon,authenticated;
create or replace function public.moda_v4_commerce(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,moda_private,pg_temp as $$
declare
 u uuid:=auth.uid(); pr public.profiles; adm boolean; fin boolean;
 today text:=(now() at time zone 'America/Sao_Paulo')::date::text;
 stamp text:=to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 d jsonb:=coalesce(args->'data','{}'); k text:=args->>'kind';
 item text:=coalesce(nullif(d->>'id',''),args->>'id',gen_random_uuid()::text);
 shop text:=d->>'merchant'; st text:=d->>'store'; state text:=d->>'state';
 v v4_vouchers; rev v4_offer_versions; unitrow v4_stores; fee v4_fees; inv v4_invoices; charge v4_charges;
 cnt integer; total integer; credit integer; carry integer; amt integer; codeval text; res jsonb;
begin
 if u is null then raise insufficient_privilege using message='Faça login.'; end if;
 if op not in ('marketplace','partners','roles','finance','check','walletVoucher') then
   perform pg_advisory_xact_lock(124507,4);
 end if;
 pr:=moda_private.actor();
 adm:=coalesce(pr.role in ('admin','superadmin'),false);
 fin:=coalesce(pr.role='superadmin',false) or exists(select from v4_finance_members where user_id=u and active=1);
 if op in ('commerce','saveFinance') then
   if octet_length(d::text)>10000 then raise invalid_parameter_value; end if;
   if k in ('merchant_status','offer_status','reverse') and coalesce(length(btrim(d->>'reason')),0) not between 1 and 300 then raise invalid_parameter_value; end if;
   if k in ('fee','payment') and coalesce(d->>'amount','') !~ '^[0-9]{1,7}([,.][0-9]{1,2})?$' then raise invalid_parameter_value; end if;
   if k='merchant' and (regexp_replace(coalesce(d->>'document',''),'[^0-9]','','g') !~ '^[0-9]{14}$' or coalesce(length(trim(d->>'legal_name')),0)<1 or coalesce(length(trim(d->>'contact')),0)<1) then raise invalid_parameter_value; end if;
   if k in ('merchant','store','offer') and coalesce(length(trim(d->>'name')),0) not between 1 and 100 then raise invalid_parameter_value; end if;
   if k in ('merchant','store') and (coalesce(length(trim(d->>'city')),0)<1 or upper(coalesce(d->>'region','')) !~ '^[A-Z]{2}$') then raise invalid_parameter_value; end if;
   if k in ('merchant','offer','fee') and coalesce(length(trim(d->>'terms')),0) not between 1 and 700 then raise invalid_parameter_value; end if;
   if k='store' and (regexp_replace(coalesce(d->>'cep',''),'[^0-9]','','g') !~ '^[0-9]{8}$' or coalesce(length(trim(d->>'address')),0)<1) then raise invalid_parameter_value; end if;
   if k='offer' and ((d->>'stock')::int not between 1 and 1000000 or (d->>'cost')::int not between 1 and 1000000 or (d->>'per_user')::int not between 1 and 100 or coalesce(length(trim(d->>'description')),0)<1 or coalesce(length(trim(d->>'category')),0)<1) then raise invalid_parameter_value; end if;
   if k='payment' and coalesce(length(trim(d->>'reference')),0) not between 1 and 180 then raise invalid_parameter_value; end if;
 end if;
 case op
 when 'roles' then return coalesce((select jsonb_agg(to_jsonb(q)) from (select 'merchant' as role where exists(select from v4_merchants where owner=u)
union all select 'store_staff' where exists(select from v4_store_members where user_id=u and active=1)
union all select 'finance' where fin) q),'[]'::jsonb);
 when 'partners' then
 
 return jsonb_build_object(
 'shops',coalesce((select jsonb_agg(to_jsonb(q)) from (select * from v4_merchants where owner=u order by name) q),'[]'::jsonb),
 'merchants',coalesce((select jsonb_agg(to_jsonb(q)) from (select * from v4_merchants where owner=u or adm order by created_at desc limit 100) q),'[]'::jsonb),
 'stores',coalesce((select jsonb_agg(to_jsonb(q)) from (select s.*,m.name merchant_name from v4_stores s join v4_merchants m on m.id=s.merchant where m.owner=u or adm order by s.name limit 100) q),'[]'::jsonb),
 'offers',coalesce((select jsonb_agg(to_jsonb(q)) from (select r.*,o.store,s.name store_name from v4_offer_versions r join v4_offers o on o.id=r.offer_id join v4_stores s on s.id=o.store join v4_merchants m on m.id=s.merchant where m.owner=u or adm order by r.created_at desc limit 150) q),'[]'::jsonb),
 'members',coalesce((select jsonb_agg(to_jsonb(q)) from (select a.*,s.name from v4_store_members a join v4_stores s on s.id=a.store join v4_merchants m on m.id=s.merchant where m.owner=u or adm order by s.name limit 100) q),'[]'::jsonb),
 'units',coalesce((select jsonb_agg(to_jsonb(q)) from (select s.id,s.name from v4_stores s join v4_merchants m on m.id=s.merchant where m.owner=u or exists(select from v4_store_members a where a.store=s.id and a.user_id=u and a.active=1)) q),'[]'::jsonb),
 'fees',coalesce((select jsonb_agg(to_jsonb(q)) from (select f.*,m.id merchant,exists(select from v4_fee_acceptance a where a.merchant=m.id and a.fee=f.id) accepted from v4_merchants m join v4_fees f on f.active=1 and (f.scope='platform' or f.scope='merchant' and f.scope_id=m.id or f.scope='store' and exists(select from v4_stores s where s.id=f.scope_id and s.merchant=m.id) or f.scope='offer' and exists(select from v4_offers o join v4_stores s on s.id=o.store where o.id=f.scope_id and s.merchant=m.id)) where m.owner=u order by f.created_at desc) q),'[]'::jsonb),
 'admin',adm,
 'finance',fin);
 when 'marketplace' then
 
 return jsonb_build_object(
 'items',coalesce((select jsonb_agg(to_jsonb(q)) from (select r.id,r.offer_id,r.name,r.description,r.category,r.terms,r.cost,r.stock,r.expires_on,m.name merchant_name,s.name store_name,s.city,s.region,s.cep,s.id store_id from v4_offer_versions r join v4_offers o on o.active_version=r.id join v4_stores s on s.id=o.store join v4_merchants m on m.id=s.merchant where m.status='approved' and s.active=1 and r.status='approved' and today between r.starts_on and r.expires_on and exists(select from moda_private.accepted_offer_fee(m.id,s.id,o.id,today)) and position(lower(coalesce(args->>'category','')) in lower(r.category))>0 and starts_with(s.cep,regexp_replace(coalesce(args->>'cep',''),'[^0-9]','','g')) and (coalesce(args->>'store','')='' or s.id=args->>'store') and position(lower(coalesce(args->>'query','')) in lower(concat_ws(' ',r.name,m.name,s.name,r.description,r.category)))>0 order by (lower(s.city)=lower(coalesce(nullif(args->>'city',''),(select p.city from v4_preferences f join public.collection_points p on p.id=f.last_point where f.user_id=u),''))) desc,s.city,r.name,r.id limit 25 offset (24*(greatest(1,least(100000,coalesce((args->>'page')::int,1)))-1))) q),'[]'::jsonb),
 'balance',coalesce(pr.points,0));
 when 'finance' then
 if not fin and not exists(select from v4_merchants where owner=u) then raise insufficient_privilege using message='Permissão financeira necessária.'; end if;
 return jsonb_build_object(
 'merchants',coalesce((select jsonb_agg(to_jsonb(q)) from (select id,name,status from v4_merchants where owner=u or fin order by name) q),'[]'::jsonb),
 'charges',coalesce((select jsonb_agg(to_jsonb(q)) from (select c.*,a.label,s.name location from v4_charges c join v4_merchants m on m.id=c.merchant left join v4_vouchers a on a.id=c.voucher left join v4_stores s on s.id=c.store where fin or m.owner=u order by c.created_at desc limit 300) q),'[]'::jsonb),
 'invoices',coalesce((select jsonb_agg(to_jsonb(q)) from (select i.*,m.name organization,(select coalesce(sum(p.cents),0) from v4_payments p where p.invoice=i.id) paid_cents from v4_invoices i join v4_merchants m on m.id=i.merchant where fin or m.owner=u order by i.month desc limit 120) q),'[]'::jsonb),
 'payments',coalesce((select jsonb_agg(to_jsonb(q)) from (select p.invoice,p.cents,p.reference,p.received_on from v4_payments p join v4_invoices i on i.id=p.invoice join v4_merchants m on m.id=i.merchant where fin or m.owner=u order by p.received_on desc limit 150) q),'[]'::jsonb),
 'fees',coalesce((select jsonb_agg(to_jsonb(q)) from (select * from v4_fees where fin order by created_at desc limit 100) q),'[]'::jsonb),
 'privileged',fin,
 'superadmin',pr.role='superadmin');
 when 'walletVoucher' then
   select * into strict v from v4_vouchers where donor=u and id=item and status='active' and expires_on>=today;
   return jsonb_build_object('code',v.code,'id',v.id);
 when 'wallet','cancel' then
   if op='cancel' and not exists(select from v4_vouchers where donor=u and id=item and status='active' and refundable=1 and expires_on>=today) then raise exception 'Cancelamento indisponível.'; end if;
   for v in select * from v4_vouchers where donor=u and status='active' and (op='wallet' and expires_on<today or op='cancel' and id=item) loop
     perform moda_private.close_commercial_voucher(v.id,case when op='wallet' then 'expired' else 'cancelled' end,today);
   end loop;
   return coalesce((select jsonb_agg(to_jsonb(q)) from (select a.id,a.label,a.conditions,a.points,a.status,a.expires_on,a.redeemed_at,a.used_at,a.restored,a.refundable,case when a.status='active' then a.code end code,s.name location,s.city,s.address from v4_vouchers a join v4_stores s on s.id=a.store where a.donor=u order by a.redeemed_at desc limit 100) q),'[]');
 when 'redeem' then
   select * into v from v4_vouchers where donor=u and request_id=(args->>'request')::uuid::text;
   if found then return to_jsonb(v.id); end if;
   select r.* into strict rev from v4_offer_versions r join v4_offers o on o.active_version=r.id join v4_stores s on s.id=o.store join v4_merchants m on m.id=s.merchant where r.id=args->>'version' and r.status='approved' and r.stock>0 and today between r.starts_on and r.expires_on and s.active=1 and m.status='approved';
   select s.* into strict unitrow from v4_stores s join v4_offers o on o.store=s.id where o.id=rev.offer_id;
   select count(*) into cnt from v4_vouchers a join v4_offer_versions r on r.id=a.version where a.donor=u and r.offer_id=rev.offer_id and (a.status='used' or a.status='active' and a.expires_on>=today);
   if cnt>=rev.per_user then raise exception 'Limite de resgates atingido.'; end if;
   select * into fee from moda_private.accepted_offer_fee(unitrow.merchant,unitrow.id,rev.offer_id,today);
   if fee.id is null then raise exception 'Condição comercial aguardando aceite.'; end if;
   update public.profiles set points=points-rev.cost where id=u and points>=rev.cost;
   if not found then raise exception 'Saldo insuficiente.'; end if;
   item:=gen_random_uuid()::text;
   codeval:='VCH-'||upper(encode(extensions.gen_random_bytes(10),'hex'));
   update v4_offer_versions set stock=stock-1 where id=rev.id;
   insert into v4_vouchers(id,request_id,donor,version,store,code_hash,code,label,conditions,points,status,expires_on,redeemed_at,fee_version,fee_cents,refundable)
   values(item,(args->>'request')::uuid::text,u,rev.id,unitrow.id,encode(extensions.digest(codeval,'sha256'),'hex'),codeval,rev.name,rev.terms,rev.cost,'active',least((today::date+rev.validity_days)::text,rev.expires_on),stamp,fee.id,fee.cents,rev.refundable);
   insert into public.points_ledger(user_id,amount,source,source_id) values(u,-rev.cost,'redemption',item::uuid);
   perform moda_private.notify(u,'Voucher na carteira','Apresente o código na unidade indicada.','/carteira');
   return to_jsonb(item);
 when 'check','use' then
   select a.* into strict v from v4_vouchers a join v4_stores s on s.id=a.store join v4_merchants m on m.id=s.merchant where a.code=args->>'code' and s.active=1 and m.status='approved' and (m.owner=u or exists(select from v4_store_members sm where sm.store=s.id and sm.user_id=u and sm.active=1));
   if op='check' then return jsonb_build_object('label',v.label,'conditions',v.conditions,'expires_on',v.expires_on,'used_at',v.used_at,'status',case when v.status='active' and v.expires_on<today then 'expired' else v.status end); end if;
   if v.donor=u or v.status<>'active' or v.expires_on<today then raise exception 'Utilização indisponível.'; end if;
   update v4_vouchers set status='used',used_by=u,used_at=stamp where id=v.id;
   if v.fee_cents is not null then
     insert into v4_charges(id,voucher,merchant,store,cents,kind,created_at,business_on) select gen_random_uuid()::text,v.id,s.merchant,s.id,v.fee_cents,'usage',stamp,today from v4_stores s where s.id=v.store;
   end if;
   perform moda_private.notify(v.donor,'Voucher utilizado','A unidade registrou a utilização.','/carteira');
   item:=v.id;
 when 'commerce' then
   case k
   when 'merchant' then
     insert into v4_merchants(id,owner,name,legal_name,document,contact,city,region,status,terms,created_at) values(item,u,d->>'name',d->>'legal_name',regexp_replace(d->>'document','[^0-9]','','g'),d->>'contact',d->>'city',upper(d->>'region'),'review',d->>'terms',stamp);
   when 'merchant_status' then
     if not adm or state not in ('approved','rejected','suspended') then raise insufficient_privilege; end if;
     update v4_merchants set status=state,reason=d->>'reason' where id=item and status<>state returning owner into pr.id;
     if not found then raise no_data_found; end if;
     perform moda_private.notify(pr.id,'Cadastro comercial atualizado',d->>'reason','/partners');
   when 'store' then
     if not exists(select from v4_merchants where id=shop and owner=u and status='approved') then raise insufficient_privilege; end if;
     insert into v4_stores values(item,shop,d->>'name',d->>'city',upper(d->>'region'),d->>'address',regexp_replace(d->>'cep','[^0-9]','','g'),coalesce((d->>'active')::int,0))
     on conflict(id) do update set name=excluded.name,city=excluded.city,region=excluded.region,address=excluded.address,cep=excluded.cep,active=excluded.active where v4_stores.merchant=shop;
     if not found then raise insufficient_privilege; end if;
   when 'store_member','offer' then
     select s.* into strict unitrow from v4_stores s join v4_merchants m on m.id=s.merchant where s.id=st and m.owner=u and m.status='approved';
     if k='store_member' then
       if u=(d->>'user_id')::uuid then raise insufficient_privilege; end if;
       insert into v4_store_members values(st,(d->>'user_id')::uuid,coalesce((d->>'active')::int,0)) on conflict(store,user_id) do update set active=excluded.active;
     else
       if unitrow.active<>1 or (d->>'expires')::date<greatest(today::date,(d->>'starts')::date) then raise exception 'Confira a unidade e a vigência.'; end if;
       insert into v4_offers(id,store) values(item,st) on conflict(id) do nothing;
       if not exists(select from v4_offers where id=item and store=st) then raise insufficient_privilege; end if;
       insert into v4_offer_versions(id,offer_id,name,description,category,terms,cost,stock,starts_on,expires_on,validity_days,per_user,refundable,status,created_at)
       values(gen_random_uuid()::text,item,d->>'name',d->>'description',d->>'category',d->>'terms',(d->>'cost')::int,(d->>'stock')::int,((d->>'starts')::date)::text,((d->>'expires')::date)::text,(d->>'validity')::int,(d->>'per_user')::int,coalesce((d->>'refundable')::int,0),'review',stamp);
     end if;
   when 'offer_status' then
     select * into strict rev from v4_offer_versions where id=item;
     select s.* into strict unitrow from v4_stores s join v4_offers o on o.store=s.id where o.id=rev.offer_id;
     if not (adm or state='paused' and exists(select from v4_merchants where id=unitrow.merchant and owner=u)) then raise insufficient_privilege; end if;
     if not (rev.status='review' and state in ('approved','rejected') or rev.status='approved' and state='paused') then raise exception 'Transição indisponível.'; end if;
     if state='approved' then
       if unitrow.active<>1 or not exists(select from v4_merchants where id=unitrow.merchant and status='approved') then raise exception 'Unidade indisponível.'; end if;
       update v4_offer_versions set status='superseded' where id=(select active_version from v4_offers where id=rev.offer_id);
       update v4_offers set active_version=item where id=rev.offer_id;
     end if;
     update v4_offer_versions set status=state,note=d->>'reason' where id=item;
   when 'fee_accept' then
     if not exists(select from jsonb_array_elements(public.moda_v4_commerce('partners','{}')->'fees') e where e->>'merchant'=shop and e->>'id'=item) then raise insufficient_privilege; end if;
     insert into v4_fee_acceptance values(shop,item,u,stamp) on conflict do nothing;
   else raise invalid_parameter_value; end case;
 when 'saveFinance' then
   if not fin then raise insufficient_privilege; end if;
   case k
   when 'finance_member' then
     if pr.role<>'superadmin' or u=(d->>'user_id')::uuid then raise insufficient_privilege; end if;
     insert into v4_finance_members values((d->>'user_id')::uuid,coalesce((d->>'active')::int,0)) on conflict(user_id) do update set active=excluded.active;
   when 'fee' then
     if not (d->>'scope'='platform' or d->>'scope'='merchant' and exists(select from v4_merchants where id=d->>'target') or d->>'scope'='store' and exists(select from v4_stores where id=d->>'target') or d->>'scope'='offer' and exists(select from v4_offers where id=d->>'target')) then raise invalid_parameter_value; end if;
     if (d->>'starts')::date<today::date or nullif(d->>'expires','')::date<(d->>'starts')::date then raise invalid_parameter_value; end if;
     insert into v4_fees values(item,d->>'scope',case when d->>'scope'='platform' then '' else d->>'target' end,(replace(d->>'amount',',','.')::numeric*100)::int,((d->>'starts')::date)::text,(nullif(d->>'expires','')::date)::text,d->>'terms',1,stamp);
   when 'deactivate_fee' then
     update v4_fees set active=0 where id=item;
     if not found then raise no_data_found; end if;
   when 'reverse' then
     select * into strict charge from v4_charges where id=item and kind='usage';
     insert into v4_charges(id,voucher,merchant,store,cents,kind,reversal_of,reason,created_at,business_on) values(gen_random_uuid()::text,charge.voucher,charge.merchant,charge.store,-charge.cents,'credit',charge.id,d->>'reason',stamp,today);
   when 'close' then
     if d->>'month' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or d->>'month'>=left(today,7) or (d->>'due')::date<today::date then raise invalid_parameter_value; end if;
     select * into inv from v4_invoices where merchant=shop and month=d->>'month';
     if found then return to_jsonb(inv.id); end if;
     if exists(select from v4_invoices where merchant=shop and month>d->>'month') or exists(select from v4_charges where merchant=shop and invoice is null and left(business_on,7)<d->>'month') then raise exception 'Feche os meses em ordem cronológica.'; end if;
     select count(*),sum(cents) into cnt,total from v4_charges where merchant=shop and invoice is null and left(business_on,7)=d->>'month';
     if cnt=0 then raise exception 'Sem lançamentos para fechar.'; end if;
     credit:=coalesce((select cents from v4_finance_credit where merchant=shop),0);
     carry:=greatest(0,credit-total);
     insert into v4_invoices values(item,shop,d->>'month',((d->>'due')::date)::text,greatest(0,total-credit),stamp);
     update v4_charges set invoice=item where merchant=shop and invoice is null and left(business_on,7)=d->>'month';
     insert into v4_finance_credit values(shop,carry) on conflict(merchant) do update set cents=excluded.cents;
     insert into v4_invoice_credit_application values(item,greatest(0,credit-carry),carry);
     perform moda_private.notify((select owner from v4_merchants where id=shop),'Demonstrativo mensal disponível','Consulte o período.','/financeiro');
   when 'payment' then
     select * into strict inv from v4_invoices where id=item;
     amt:=(replace(d->>'amount',',','.')::numeric*100)::int;
     if amt<=0 or amt+(select coalesce(sum(cents),0) from v4_payments where invoice=item)>inv.net_cents or (d->>'received')::date>today::date then raise exception 'Pagamento inválido.'; end if;
     insert into v4_payments values(gen_random_uuid()::text,item,u,amt,d->>'reference',((d->>'received')::date)::text,stamp);
   else raise invalid_parameter_value; end case;
 else raise invalid_parameter_value; end case;
 insert into public.audit_log(actor,action,entity,entity_id,change) values(u,'updated',op,item,jsonb_build_object('kind',k));
 return to_jsonb(item);
end $$;
revoke all on function public.moda_v4_commerce(text,jsonb) from public;
grant execute on function public.moda_v4_commerce(text,jsonb) to authenticated;
revoke execute on function public.moda_v4_commerce(text,jsonb) from anon;
