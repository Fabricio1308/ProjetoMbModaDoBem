begin;
do $test$
declare
 merchant_user uuid:=gen_random_uuid(); donor uuid:=gen_random_uuid(); manager uuid:=gen_random_uuid(); a uuid;
 shop text; st text; offer text; ver text; ticket text; code text; inv_id text; today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 foreach a in array array[merchant_user,donor,manager] loop
   insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values(a,now(),'{"display_name":"Teste comercial"}');
   insert into auth.sessions(id,user_id,created_at,updated_at) values(gen_random_uuid(),a,now(),now());
 end loop;
 update public.profiles set role='superadmin' where id=manager;
 update public.profiles set points=100 where id=donor;
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',merchant_user,'session_id',id,'role','authenticated')::text from auth.sessions where user_id=merchant_user),true);
 shop:=public.moda_v4_commerce('commerce','{"kind":"merchant","data":{"name":"Teste","legal_name":"Teste loja","document":"00000000000042","contact":"Teste","city":"Barueri","region":"SP","terms":"Simulado"}}')#>>'{}';
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',manager,'session_id',id,'role','authenticated')::text from auth.sessions where user_id=manager),true);
 perform public.moda_v4_commerce('commerce',jsonb_build_object('kind','merchant_status','data',jsonb_build_object('id',shop,'state','approved','reason','Teste')));
 perform public.moda_v4_commerce('saveFinance',jsonb_build_object('kind','fee','data',jsonb_build_object('scope','merchant','target',shop,'amount','1,50','starts',today,'terms','Teste')));
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',merchant_user,'session_id',id,'role','authenticated')::text from auth.sessions where user_id=merchant_user),true);
 perform public.moda_v4_commerce('commerce',jsonb_build_object('kind','fee_accept','data',jsonb_build_object('id',public.moda_v4_commerce('partners','{}')->'fees'->0->>'id','merchant',shop)));
 st:=public.moda_v4_commerce('commerce',jsonb_build_object('kind','store','data',jsonb_build_object('merchant',shop,'name','Unidade teste','city','Barueri','region','SP','address','Teste','cep','00000000','active','1')))#>>'{}';
 offer:=public.moda_v4_commerce('commerce',jsonb_build_object('kind','offer','data',jsonb_build_object('store',st,'name','Vale teste','description','Teste','category','Teste','terms','Teste','starts',today,'expires',today+7,'cost',20,'stock',2,'validity',3,'per_user',2,'refundable',1)))#>>'{}';
 select id into strict ver from moda_private.v4_offer_versions where offer_id=offer;
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',manager,'session_id',id,'role','authenticated')::text from auth.sessions where user_id=manager),true);
 perform public.moda_v4_commerce('commerce',jsonb_build_object('kind','offer_status','data',jsonb_build_object('id',ver,'state','approved','reason','Teste')));
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',donor,'session_id',id,'role','authenticated')::text from auth.sessions where user_id=donor),true);
 if jsonb_array_length(public.moda_v4_commerce('marketplace',jsonb_build_object('store',st))->'items')<>1 then raise exception 'Oferta ausente'; end if;
 ticket:=public.moda_v4_commerce('redeem',jsonb_build_object('version',ver,'request',gen_random_uuid()))#>>'{}';
 perform public.moda_v4_commerce('cancel',jsonb_build_object('id',ticket));
 if (select points from public.profiles where id=donor)<>100 then raise exception 'Falha no reembolso'; end if;
 ticket:=public.moda_v4_commerce('redeem',jsonb_build_object('version',ver,'request',gen_random_uuid()))#>>'{}';
 code:=public.moda_v4_commerce('walletVoucher',jsonb_build_object('id',ticket))->>'code';
 perform public.moda_v4_commerce('wallet','{}');
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',merchant_user,'session_id',id,'role','authenticated')::text from auth.sessions where user_id=merchant_user),true);
 perform public.moda_v4_commerce('check',jsonb_build_object('code',code));
 perform public.moda_v4_commerce('use',jsonb_build_object('code',code));
 begin
   perform public.moda_v4_commerce('use',jsonb_build_object('code',code));
   raise check_violation;
 exception when raise_exception then null;
 end;
 if (public.moda_v4_commerce('finance','{}')->'charges'->0->>'cents')::int<>150 then raise exception 'Comiss�o incorreta'; end if;
 update moda_private.v4_charges set business_on=(today-interval '1 month')::date::text where voucher=ticket;
 perform set_config('request.jwt.claims',(select jsonb_build_object('sub',manager,'session_id',id,'role','authenticated')::text from auth.sessions where user_id=manager),true);
 inv_id:=public.moda_v4_commerce('saveFinance',jsonb_build_object('kind','close','data',jsonb_build_object('merchant',shop,'month',to_char(today-interval '1 month','YYYY-MM'),'due',today+7)))#>>'{}';
 perform public.moda_v4_commerce('saveFinance',jsonb_build_object('kind','payment','data',jsonb_build_object('id',inv_id,'amount','1,50','reference',gen_random_uuid(),'received',today)));
 if (select sum(cents) from moda_private.v4_payments p where p.invoice=inv_id) is distinct from 150::bigint then raise exception 'Pagamento incorreto'; end if;
end $test$;
rollback;
