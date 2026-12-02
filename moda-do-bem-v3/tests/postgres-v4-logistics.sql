do $$
declare
  inspector uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); manager uuid:=gen_random_uuid(); operator_user uuid:=gen_random_uuid();
  session_key uuid; collector_id uuid; pickup_id uuid; destination_id uuid; batch_id uuid; body jsonb;
begin
  begin
    insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at)
    select u,'test-logistics-'||u||'@example.test','{"display_name":"Operação fictícia"}',now()
      from unnest(array[inspector,outsider,manager,operator_user]) u;
    insert into auth.sessions(id,user_id,created_at,updated_at)
      select gen_random_uuid(),u,now(),now() from unnest(array[inspector,outsider,manager,operator_user]) u;
    update public.profiles set role='superadmin' where id=manager;
    select id into session_key from auth.sessions where user_id=manager;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'session_id',session_key)::text,true);
    perform public.moda_save_catalog('points','{"id":"lgt","name":"Coleta fictícia","city":"Barueri","state":"SP","active":true}');
    perform public.moda_save_catalog('points','{"id":"other-lgt","name":"Outro ponto fictício","city":"Barueri","state":"SP","active":true}');
    perform public.moda_v4('save',jsonb_build_object('kind','member','data',jsonb_build_object('user_id',inspector,'point','lgt','role','inspector','active','1')));
    perform public.moda_v4('save',jsonb_build_object('kind','member','data',jsonb_build_object('user_id',outsider,'point','other-lgt','role','inspector','active','1')));
    perform public.moda_v4('save',jsonb_build_object('kind','member','data',jsonb_build_object('user_id',operator_user,'point','lgt','role','logistics','active','1')));
    collector_id:=(public.moda_v4_logistics('write','{"kind":"collector","data":{"point":"lgt","name":"Coletor fictício","modality":"recycling","capacity":"80","unit":"l","threshold":"75","state":"active"}}')#>>'{}')::uuid;
    destination_id:=(public.moda_v4_logistics('write','{"kind":"destination","data":{"name":"Destino fictício","type":"recycler","criteria":"Tecidos secos","recycling":"1","active":"1"}}')#>>'{}')::uuid;
    select id into session_key from auth.sessions where user_id=outsider;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',session_key)::text,true);
    if jsonb_array_length(public.moda_v4_logistics('read','{}')->'collectors')<>0 then raise exception 'Leitura de outro ponto'; end if;
    begin
      perform public.moda_v4_logistics('write',jsonb_build_object('kind','occupancy','data',jsonb_build_object('id',collector_id,'percent','90')));
      raise sqlstate 'XX000' using message='Alteração de outro ponto';
    exception when no_data_found then null;
    end;
    select id into session_key from auth.sessions where user_id=inspector;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',inspector,'session_id',session_key)::text,true);
    perform public.moda_v4_logistics('write',jsonb_build_object('kind','occupancy','data',jsonb_build_object('id',collector_id,'percent','90')));
    body:=jsonb_build_object('kind','pickup','data',jsonb_build_object('id',collector_id,'priority','urgent','reason','Coletor cheio'));
    perform public.moda_v4_logistics('write',body);
    begin
      perform public.moda_v4_logistics('write',body);
      raise sqlstate 'XX000' using message='Retirada duplicada';
    exception when raise_exception then null;
    end;
    if (select occupancy from moda_private.v4_collectors where id=collector_id)<>90 then raise exception 'Ocupação alterada prematuramente'; end if;
    pickup_id:=(public.moda_v4_logistics('read','{}')#>>'{pickups,0,id}')::uuid;
    select id into session_key from auth.sessions where user_id=manager;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'session_id',session_key)::text,true);
    perform public.moda_v4_logistics('write',jsonb_build_object('kind','movement','data',jsonb_build_object('id',pickup_id,'state','reviewing')));
    perform public.moda_v4_logistics('write',jsonb_build_object('kind','movement','data',jsonb_build_object('id',pickup_id,'state','scheduled','operator',operator_user,'schedule',current_date)));
    select id into session_key from auth.sessions where user_id=operator_user;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',operator_user,'session_id',session_key)::text,true);
    perform public.moda_v4_logistics('write',jsonb_build_object('kind','movement','data',jsonb_build_object('id',pickup_id,'state','collecting')));
    perform public.moda_v4_logistics('write',jsonb_build_object('kind','movement','data',jsonb_build_object('id',pickup_id,'state','collected','percent','5')));
    body:=jsonb_build_object('kind','batch','data',jsonb_build_object('pickups',pickup_id,'destination',destination_id,'gross','9000','tare','500','pieces','15'));
    batch_id:=(public.moda_v4_logistics('write',body)#>>'{}')::uuid;
    begin
      perform public.moda_v4_logistics('write',body);
      raise sqlstate 'XX000' using message='Lote recebeu retirada repetida';
    exception when raise_exception then null;
    end;
    perform public.moda_v4_logistics('write',jsonb_build_object('kind','batch_status','data',jsonb_build_object('id',batch_id,'state','transit')));
    perform public.moda_v4_logistics('write',jsonb_build_object('kind','batch_status','data',
      jsonb_build_object('id',batch_id,'state','delivered','grams','8400','pieces','14','proof','Recibo fictício')));
    if public.moda_v4_logistics('read','{}')#>>'{batches,0,delivered_g}'<>'8400' then raise exception 'Peso indevido'; end if;
    if has_table_privilege('authenticated','moda_private.v4_batches','select') or
      has_function_privilege('anon','public.moda_v4_logistics(text,jsonb)','execute') then raise exception 'Privilégios indevidos'; end if;
    raise sqlstate 'Z9003';
  exception when sqlstate 'Z9003' then null;
  end;
end;
$$;
select 'passed' as logistics_postgres,not exists(select 1 from auth.users where email like 'test-logistics-%') as fixtures_removed;
