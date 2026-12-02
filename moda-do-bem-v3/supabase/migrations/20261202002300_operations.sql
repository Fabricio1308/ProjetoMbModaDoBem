create function moda_private.actor() returns public.profiles language plpgsql stable security definer set search_path='' as $$
declare p public.profiles;
begin
  if auth.uid() is null or not exists(select 1 from auth.sessions s
     where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid() and (s.not_after is null or s.not_after>now())) then
    raise exception 'Sessão inválida.' using errcode='42501';
  end if;
  select * into p from public.profiles where id=auth.uid();
  if not found then raise exception 'Perfil indisponível.' using errcode='42501'; end if;
  return p;
end $$;

create function moda_private.catalog(editor boolean default false) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'categories',coalesce((select jsonb_agg(to_jsonb(c) order by array_position(array['Camisetas','Calças','Moletons','Vestidos'],id) nulls last,label)
      from public.categories c where editor or active),'[]'),
  'points',coalesce((select jsonb_agg(to_jsonb(p) order by name) from public.collection_points p
      where editor or active or id='etec-antonio-furlan'),'[]'),
  'campaigns',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('pieces',coalesce(s.pieces,0)) order by starts_at desc)
      from public.campaigns c left join (select campaign,sum(quantity) pieces from public.donations where status='approved' group by campaign) s on s.campaign=c.id
      where editor or active),'[]'),
  'rewards',coalesce((select jsonb_agg(to_jsonb(r) order by amount,name) from public.rewards r where editor or active or id in ('vale-50','vale-100')),'[]'),
  'partners',coalesce((select jsonb_agg(to_jsonb(p) order by name) from public.partners p where editor or active),'[]'),
  'impact',(select jsonb_build_object('donations',count(*),'pieces',coalesce(sum(quantity),0)) from public.donations where status='approved'))
$$;

create function moda_private.moda_read(op text, args jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  a public.profiles;
  d public.donations;
  privileged boolean;
  team boolean;
  result jsonb;
  skip integer := least(2500,greatest(0,coalesce((args->>'offset')::integer,0)));
  fstatus text := nullif(args->>'status','');
  since date := nullif(args->>'since','')::date;
  filter_protocol text := nullif(args->>'protocol','');
begin
  if op='catalog' then return moda_private.catalog(false); end if;
  a:=moda_private.actor();
  team:=a.role in ('operator','admin','superadmin');
  privileged:=a.role in ('admin','superadmin');
  case op
  when 'profile' then
    return to_jsonb(a) - 'terms_at' - 'created_at' - 'points';
  when 'dashboard' then
    return jsonb_build_object(
      'overview',(select jsonb_build_object('balance',a.points,'total',count(*),'redemptions',(select count(*) from public.reward_redemptions where user_id=a.id),
        'pending',count(*) filter(where status in ('pending','received','reviewing')),'approved',count(*) filter(where status='approved'),
        'pieces',coalesce(sum(quantity) filter(where status='approved'),0),'earned',coalesce(sum(awarded),0),
        'months',coalesce((select jsonb_agg(to_jsonb(q) order by q.month) from
           (select to_char(created_at,'YYYY-MM') as month,sum(quantity) as pieces from public.donations where user_id=a.id and status='approved' group by 1 order by 1 desc limit 6) q),'[]'))
        from public.donations where user_id=a.id),
      'donations',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from
        (select * from public.donations where user_id=a.id and (fstatus is null or status=fstatus) and (since is null or created_at>=since) order by created_at desc limit 25 offset skip) q),'[]'),
      'redemptions',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from
        (select * from public.reward_redemptions where user_id=a.id order by created_at desc limit 25) q),'[]'),
      'ledger',coalesce((select jsonb_agg(to_jsonb(q) order by q.id desc) from
        (select * from public.points_ledger where user_id=a.id order by id desc limit 35) q),'[]'),
      'unread',(select count(*) from public.notifications where user_id=a.id and read_at is null));
  when 'donation' then
    select * into d from public.donations where id=(args->>'id')::uuid and (user_id=a.id or team);
    if not found then raise exception 'Doação não encontrada.' using errcode='P0002'; end if;
    return to_jsonb(d)||jsonb_build_object('history',coalesce((
      select jsonb_agg(jsonb_build_object('status',h.status,'note',h.note,'created_at',h.created_at) order by h.id)
      from public.donation_history h where donation_id=d.id),'[]'));
  when 'notifications' then
    return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from
      (select * from public.notifications where user_id=a.id order by created_at desc limit 50) q),'[]');
  when 'admin' then
    if not team then raise exception 'Esta área é exclusiva da equipe.' using errcode='42501'; end if;
    result:=jsonb_build_object(
      'overview',(select jsonb_build_object('users',(select count(*) from public.profiles),
        'total',count(*),'pending',count(*) filter(where status in ('pending','received','reviewing')),
        'approved',count(*) filter(where status='approved'),'rejected',count(*) filter(where status='rejected'),
        'pieces',coalesce(sum(quantity) filter(where status='approved'),0),'credits',coalesce(sum(awarded),0),
        'spent',(select coalesce(sum(cost),0) from public.reward_redemptions),'issued',(select count(voucher) from public.reward_redemptions),
        'months',coalesce((select jsonb_agg(to_jsonb(q) order by q.month) from
           (select to_char(created_at,'YYYY-MM') as month,sum(quantity) as pieces from public.donations where status='approved' group by 1 order by 1 desc limit 6) q),'[]'))
        from public.donations),
      'donations',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from
        (select r.*,p.name as donor from public.donations r left join public.profiles p on p.id=r.user_id
         where (fstatus is null or r.status=fstatus) and (filter_protocol is null or r.protocol=filter_protocol)
         order by r.created_at desc limit 25 offset skip) q),'[]'));
    if privileged then
      result:=result||jsonb_build_object('catalog',moda_private.catalog(true),
        'redemptions',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from
          (select r.*,p.name as donor from public.reward_redemptions r left join public.profiles p on p.id=r.user_id order by r.created_at desc limit 40) q),'[]'),
        'audit',coalesce((select jsonb_agg(to_jsonb(q) order by q.id desc) from
          (select id,action,entity,entity_id,created_at from public.audit_log order by id desc limit 40) q),'[]'));
    end if;
    if a.role='superadmin' then
      result:=result||jsonb_build_object('users',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc)
        from (select p.id,p.name,p.role,u.email,p.created_at from public.profiles p join auth.users u on u.id=p.id order by p.created_at desc limit 50) q),'[]'));
    end if;
    return result;
  else raise exception 'Operação inválida.' using errcode='22023';
  end case;
end $$;

create function moda_private.notify(who uuid, msg_title text, msg_body text, href text) returns void
language sql security definer set search_path='' as $$
 insert into public.notifications(user_id,title,body,link)
 select id,msg_title,msg_body,href from public.profiles where id=who and preferences
$$;

create function moda_private.moda_write(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 a public.profiles := moda_private.actor();
 d public.donations;
 r public.rewards;
 red public.reward_redemptions;
 id uuid;
 team boolean := a.role in ('operator','admin','superadmin');
 privileged boolean := a.role in ('admin','superadmin');
 target text := args->>'target';
 reason text := nullif(left(args->>'reason',300),'');
 cat text := args->>'category';
 condition_value text := args->>'condition';
 quantity_value integer;
 amount_value integer;
 image_path text := args->>'image_key';
 market_day date := (now() at time zone 'America/Sao_Paulo')::date;
 name_value text;
begin
 case op
 when 'profile' then
   update public.profiles set name=btrim(args->>'name'),preferences=(args->>'preferences')::boolean where profiles.id=a.id;
 when 'avatar' then
   if image_path is distinct from a.id::text||'/avatar' then raise exception 'Imagem inválida.' using errcode='22023'; end if;
   update public.profiles set avatar_key=image_path where profiles.id=a.id;
 when 'mark_read' then
   update public.notifications set read_at=now() where user_id=a.id and read_at is null and (args->>'id' is null or notifications.id=(args->>'id')::uuid);
 when 'donate' then
   id:=(args->>'id')::uuid;
   perform pg_advisory_xact_lock(hashtextextended(id::text,0));
   if exists(select 1 from public.donations x where x.id=moda_write.id and user_id=a.id) then return to_jsonb(id); end if;
   quantity_value:=(args->>'quantity')::integer;
   if not exists(select 1 from public.collection_points p where p.id=args->>'point' and p.active) then
     raise exception 'Selecione um ponto de coleta disponível.' using errcode='P0001'; end if;
   if args->>'campaign' is not null and not exists(select 1 from public.campaigns c where c.id=args->>'campaign' and c.active
        and market_day between c.starts_at and c.ends_at and (c.point_id is null or c.point_id=args->>'point')) then
     raise exception 'Campanha indisponível para este ponto.' using errcode='P0001'; end if;
   select (rates->>condition_value)::integer*quantity_value into amount_value from public.categories where categories.id=cat and active;
   if amount_value is null or quantity_value not between 1 and 30 then raise exception 'Confira a categoria e a quantidade.' using errcode='22023'; end if;
   if image_path is not null and (image_path<>a.id::text||'/donations/'||id::text or not exists (
      select 1 from storage.objects where bucket_id='moda-private' and name=image_path)) then raise exception 'Imagem inválida.' using errcode='22023'; end if;
   insert into public.donations(id,user_id,category,condition,quantity,point,campaign,estimated,image_key)
     values(id,a.id,cat,condition_value,quantity_value,args->>'point',args->>'campaign',amount_value,image_path);
   insert into public.donation_history(donation_id,actor,status) values(id,a.id,'pending');
   perform moda_private.notify(a.id,'Doação registrada','Confira o protocolo e as instruções para a entrega.','/doacoes/'||id);
   return to_jsonb(id);
 when 'transition' then
   id:=(args->>'id')::uuid;
   select * into d from public.donations x where x.id=moda_write.id and (user_id=a.id or team) for update;
   if not found then raise exception 'Doação não encontrada.' using errcode='P0002'; end if;
   if not team and target is distinct from 'cancelled' then raise exception 'Permissão insuficiente.' using errcode='42501'; end if;
   if target is null or not ((d.status='pending' and target in ('received','cancelled')) or
     (d.status='received' and target in ('reviewing','approved','rejected')) or
     (d.status='reviewing' and target in ('approved','rejected'))) then raise exception 'Esta transição não está disponível.' using errcode='P0001'; end if;
   if target='rejected' and coalesce(length(reason),0)<3 then raise exception 'Informe o motivo da recusa.' using errcode='22023'; end if;
   cat:=case when target='approved' then coalesce(cat,d.category) else d.category end;
   condition_value:=case when target='approved' then coalesce(condition_value,d.condition) else d.condition end;
   quantity_value:=case when target='approved' then coalesce((args->>'quantity')::integer,d.quantity) else d.quantity end;
   amount_value:=0;
   if target='approved' then
     if (cat,condition_value,quantity_value)=(d.category,d.condition,d.quantity) then amount_value:=d.estimated;
     else select (rates->>condition_value)::integer*quantity_value into amount_value from public.categories where categories.id=cat; end if;
     if amount_value is null or quantity_value not between 1 and 30 then raise exception 'Confira os dados corrigidos.' using errcode='22023'; end if;
   end if;
   update public.donations set status=target,reason=moda_write.reason,category=cat,condition=condition_value,
       quantity=quantity_value,awarded=amount_value,updated_at=now() where donations.id=moda_write.id;
   insert into public.donation_history(donation_id,actor,status,note) values(id,a.id,target,reason);
   if target='approved' and d.user_id is not null then
     insert into public.points_ledger(user_id,amount,source,source_id) values(d.user_id,amount_value,'donation',id);
     update public.profiles set points=points+amount_value where profiles.id=d.user_id;
   end if;
   if team then
     insert into public.audit_log(actor,action,entity,entity_id,previous,change)
      values(a.id,target,'donation',id::text,jsonb_build_object('status',d.status),jsonb_build_object('status',target,'awarded',amount_value));
   end if;
   perform moda_private.notify(d.user_id,'Doação atualizada',case when target='approved' then 'Crédito de '||amount_value||' pontos.' else 'Confira o novo status da sua entrega.' end,'/doacoes/'||id);
 when 'redeem' then
   select points into amount_value from public.profiles where profiles.id=a.id for update;
   select x.id into id from public.reward_redemptions x where user_id=a.id and request_id=(args->>'request')::uuid;
   if found then return to_jsonb(id); end if;
   select reward.* into r from public.rewards reward join public.partners p on p.id=reward.partner_id and p.active
     where reward.id=args->>'reward' and reward.active and reward.stock>0 and (reward.expires_at is null or reward.expires_at>=market_day) for update of reward;
   if not found then raise exception 'Recompensa indisponível.' using errcode='P0001'; end if;
   if amount_value<r.cost then raise exception 'Saldo insuficiente para esse resgate.' using errcode='P0001'; end if;
   update public.profiles set points=points-r.cost where profiles.id=a.id;
   update public.rewards set stock=stock-1 where rewards.id=r.id;
   insert into public.reward_redemptions(user_id,reward_id,request_id,label,cost)
     values(a.id,r.id,(args->>'request')::uuid,r.name,r.cost) returning reward_redemptions.id into id;
   insert into public.points_ledger(user_id,amount,source,source_id) values(a.id,-r.cost,'redemption',id);
   perform moda_private.notify(a.id,'Resgate solicitado','Acompanhe a emissão do voucher no seu histórico.','/conta#resgates');
   return to_jsonb(id);
 when 'voucher' then
   if not privileged then raise exception 'Permissão administrativa necessária.' using errcode='42501'; end if;
   id:=(args->>'id')::uuid;
   select * into red from public.reward_redemptions x where x.id=moda_write.id for update;
   if not found or red.used_at is not null then raise exception 'Resgate indisponível.' using errcode='P0001'; end if;
   if args->>'use'='true' then
     if red.voucher is null or red.expires_at<market_day then raise exception 'Voucher ainda não emitido ou expirado.' using errcode='P0001'; end if;
     update public.reward_redemptions set used_at=now() where reward_redemptions.id=moda_write.id;
     target:='used';
   else
     if red.voucher is not null or nullif(btrim(args->>'code'),'') is null then raise exception 'Código já emitido ou ausente.' using errcode='P0001'; end if;
     update public.reward_redemptions set voucher=btrim(args->>'code'),expires_at=(args->>'expires')::date where reward_redemptions.id=moda_write.id;
     target:='issued';
     perform moda_private.notify(red.user_id,'Voucher disponível','Acesse seu histórico para consultar os dados do vale.','/conta#resgates');
   end if;
   insert into public.audit_log(actor,action,entity,entity_id) values(a.id,target,'redemption',id::text);
 when 'role' then
   id:=(args->>'id')::uuid;
   if a.role<>'superadmin' or a.id=id then raise exception 'Permissão insuficiente.' using errcode='42501'; end if;
   select p.role into name_value from public.profiles p where p.id=moda_write.id for update;
   if not found then raise exception 'Usuário não encontrado.' using errcode='P0002'; end if;
   update public.profiles set role=args->>'role' where profiles.id=moda_write.id;
   insert into public.audit_log(actor,action,entity,entity_id,previous,change)
     values(a.id,'role','profile',id::text,jsonb_build_object('role',name_value),jsonb_build_object('role',args->>'role'));
 else raise exception 'Operação inválida.' using errcode='22023';
 end case;
 return 'null'::jsonb;
end $$;

create function moda_private.delete_profile_cleanup() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.donation_history set note=null where donation_id in (select id from public.donations where user_id=old.id);
  update public.donations set image_key=null,reason=null where user_id=old.id;
  update public.reward_redemptions set voucher=null where user_id=old.id;
  return old;
end $$;
create trigger moda_profile_cleanup before delete on public.profiles for each row execute function moda_private.delete_profile_cleanup();

create function moda_private.save_catalog(collection text, value jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 a public.profiles:=moda_private.actor();
 previous jsonb;
 clean jsonb;
 item_id text:=value->>'id';
 cats public.categories;
 points public.collection_points;
 campaigns public.campaigns;
 rewards public.rewards;
 partners public.partners;
begin
 if a.role not in ('admin','superadmin') then raise exception 'Permissão administrativa necessária.' using errcode='42501'; end if;
 if item_id is null or length(item_id)>80 then raise exception 'Identificador inválido.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(collection||':'||item_id,0));
 case collection
 when 'categories' then
   select to_jsonb(c) into previous from public.categories c where id=item_id;
   cats:=jsonb_populate_record(null::public.categories,value);
   insert into public.categories(id,label,active,rates) values(item_id,cats.label,cats.active,cats.rates)
    on conflict(id) do update set label=excluded.label,active=excluded.active,rates=excluded.rates;
   select to_jsonb(c) into clean from public.categories c where id=item_id;
 when 'points' then
   select to_jsonb(p) into previous from public.collection_points p where id=item_id;
   points:=jsonb_populate_record(null::public.collection_points,value);
   insert into public.collection_points select (points).*
    on conflict(id) do update set name=excluded.name,address=excluded.address,city=excluded.city,state=excluded.state,
      cep=excluded.cep,hours=excluded.hours,contact=excluded.contact,instructions=excluded.instructions,active=excluded.active;
   select to_jsonb(p) into clean from public.collection_points p where id=item_id;
 when 'partners' then
   select to_jsonb(p) into previous from public.partners p where id=item_id;
   partners:=jsonb_populate_record(null::public.partners,value);
   insert into public.partners select (partners).*
    on conflict(id) do update set name=excluded.name,description=excluded.description,website=excluded.website,active=excluded.active;
   select to_jsonb(p) into clean from public.partners p where id=item_id;
 when 'campaigns' then
   select to_jsonb(c) into previous from public.campaigns c where id=item_id;
   campaigns:=jsonb_populate_record(null::public.campaigns,value);
   insert into public.campaigns select (campaigns).*
    on conflict(id) do update set name=excluded.name,description=excluded.description,target=excluded.target,starts_at=excluded.starts_at,
      ends_at=excluded.ends_at,point_id=excluded.point_id,priority_category=excluded.priority_category,active=excluded.active;
   select to_jsonb(c) into clean from public.campaigns c where id=item_id;
   if campaigns.active and not coalesce((previous->>'active')::boolean,false) then
      insert into public.notifications(user_id,title,body,link)
       select id,'Nova campanha',campaigns.name,'/campanhas' from public.profiles where preferences;
   end if;
 when 'rewards' then
   select to_jsonb(r) into previous from public.rewards r where id=item_id;
   rewards:=jsonb_populate_record(null::public.rewards,value);
   if rewards.active and not exists(select 1 from public.partners where id=rewards.partner_id and active) then
      raise exception 'Ative o parceiro antes da recompensa.' using errcode='P0001';
   end if;
   insert into public.rewards select (rewards).*
    on conflict(id) do update set name=excluded.name,description=excluded.description,amount=excluded.amount,cost=excluded.cost,
      stock=excluded.stock,active=excluded.active,expires_at=excluded.expires_at,partner_id=excluded.partner_id;
   select to_jsonb(r) into clean from public.rewards r where id=item_id;
 else raise exception 'Catálogo inválido.' using errcode='22023';
 end case;
 insert into public.audit_log(actor,action,entity,entity_id,previous,change) values(a.id,'saved',collection,item_id,previous,clean);
end $$;

revoke execute on all functions in schema moda_private from public;
grant execute on function moda_private.can_read_image(text) to authenticated;
grant execute on function moda_private.moda_read(text,jsonb) to anon, authenticated;
grant execute on function moda_private.moda_write(text,jsonb),moda_private.save_catalog(text,jsonb) to authenticated;
create function public.moda_read(op text, args jsonb default '{}') returns jsonb language sql stable set search_path='' as $$
 select moda_private.moda_read(op,args)
$$;
create function public.moda_write(op text, args jsonb default '{}') returns jsonb language sql set search_path='' as $$
 select moda_private.moda_write(op,args)
$$;
create function public.moda_save_catalog(collection text, value jsonb) returns void language sql set search_path='' as $$
 select moda_private.save_catalog(collection,value)
$$;
revoke all on function public.moda_read(text,jsonb),public.moda_write(text,jsonb),public.moda_save_catalog(text,jsonb) from public,anon,authenticated;
grant execute on function public.moda_read(text,jsonb) to anon,authenticated;
grant execute on function public.moda_write(text,jsonb),public.moda_save_catalog(text,jsonb) to authenticated;

