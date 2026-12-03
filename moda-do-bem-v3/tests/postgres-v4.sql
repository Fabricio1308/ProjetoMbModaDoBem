do $$
declare
  donor uuid:=gen_random_uuid(); inspector uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); manager uuid:=gen_random_uuid();
  session_id uuid; request_id uuid:=gen_random_uuid(); protocol text; detail jsonb; draft jsonb;
begin
  begin
    insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
      (donor,'test-v4-donor@example.test','{"display_name":"Doador fictício"}',now()),
      (inspector,'test-v4-staff@example.test','{"display_name":"Fiscal fictício"}',now()),
      (outsider,'test-v4-other@example.test','{"display_name":"Outsider fictício"}',now()),
      (manager,'test-v4-manager@example.test','{"display_name":"Equipe fictícia"}',now());
    insert into auth.sessions(id,user_id,created_at,updated_at)
      select gen_random_uuid(),u,now(),now() from unnest(array[donor,inspector,outsider,manager]) u;
    update public.profiles set role='superadmin' where id=manager;
    select id into session_id from auth.sessions where user_id=manager;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'session_id',session_id)::text,true);
    perform public.moda_save_catalog('points','{"id":"v4-test","name":"Coleta fictícia","city":"Barueri","state":"SP","active":true}');
    perform public.moda_save_catalog('points','{"id":"v4-other","name":"Outra coleta fictícia","city":"Barueri","state":"SP","active":true}');
    perform public.moda_v4('save','{"kind":"policy","data":{"point":"v4-test","max_pieces":"20","social":"1","recycling":"1","instructions":"Têxteis limpos"}}');
    perform public.moda_v4('save',jsonb_build_object('kind','member','data',jsonb_build_object('user_id',inspector,'point','v4-test','role','inspector','active','1')));
    perform public.moda_v4('save',jsonb_build_object('kind','member','data',jsonb_build_object('user_id',outsider,'point','v4-other','role','inspector','active','1')));
    select id into session_id from auth.sessions where user_id=donor;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',donor,'session_id',session_id)::text,true);
    draft:=jsonb_build_object('id',request_id,'point','v4-test','items','[
      {"quantity":2,"category":"Camisetas","condition":"Bom","destination":"social"},
      {"quantity":1,"category":"Camisetas","condition":"Bom","destination":"social"},
      {"quantity":2,"category":"Calças","condition":"Inadequado para uso","destination":"recycling"}
    ]'::jsonb);
    if public.moda_v4('create',draft)#>>'{}'<>request_id::text then raise exception 'Identificador incorreto'; end if;
    perform public.moda_v4('create',draft);
    if (select estimated from public.donations where id=request_id)<>65 then raise check_violation; end if;
    select id into session_id from auth.sessions where user_id=manager;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'session_id',session_id)::text,true);
    perform public.moda_v4('save','{"kind":"destination_rate","data":{"category":"Camisetas","recycling_points":"80","social_points":"90"}}');
    select id into session_id from auth.sessions where user_id=donor;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',donor,'session_id',session_id)::text,true);
    detail:=public.moda_v4('detail',jsonb_build_object('id',request_id));
    if jsonb_array_length(detail->'items')<>2 then raise exception 'Agrupamento incorreto'; end if;
    if (select points from public.profiles where id=donor)<>0 then raise exception 'Crédito prematuro'; end if;
    select d.protocol into protocol from public.donations d where id=request_id;
    select id into session_id from auth.sessions where user_id=outsider;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',session_id)::text,true);
    begin
      perform public.moda_v4('find',jsonb_build_object('code',protocol));
      raise sqlstate 'XX000' using message='Outro ponto leu a solicitação';
    exception when no_data_found then null;
    end;
    select id into session_id from auth.sessions where user_id=inspector;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',inspector,'session_id',session_id)::text,true);
    detail:=public.moda_v4('find',jsonb_build_object('code',protocol));
    draft:=jsonb_build_object('code',protocol,'reason','Conferência parcial','items',
      (select jsonb_agg(value||jsonb_build_object('quantity',case when value->>'destination'='recycling' then 0 else 2 end,'split_quantity',case when value->>'destination'='social' then 1 else 0 end,'reason','Divergência na conferência') order by n)
       from jsonb_array_elements(detail->'items') with ordinality q(value,n)));
    detail:=public.moda_v4('finalize',draft);
    if detail->>'result'<>'partial' or detail->>'awarded'<>'35' then raise exception 'Fiscalização incorreta %',detail; end if;
    begin
      perform public.moda_v4('finalize',draft);
      raise sqlstate 'XX000' using message='Fiscalização duplicada';
    exception when raise_exception then null;
    end;
    if (select points from public.profiles where id=donor)<>35 or
      (select count(*) from public.points_ledger where source_id=request_id)<>1 then raise exception 'Extrato incorreto'; end if;
    if has_table_privilege('authenticated','moda_private.v4_donation_items','select') or
      has_function_privilege('anon','public.moda_v4(text,jsonb)','execute') then raise exception 'Privilégios indevidos'; end if;
    raise sqlstate 'Z9002';
  exception when sqlstate 'Z9002' then null;
  end;
end;
$$;
select 'passed' as v4_postgres,not exists(select 1 from auth.users where email like 'test-v4-%') as fixtures_removed;
