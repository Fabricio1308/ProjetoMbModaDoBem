do $checks$
declare
  donor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  manager uuid:=gen_random_uuid();
  ds uuid:=gen_random_uuid();
  os uuid:=gen_random_uuid();
  ms uuid:=gen_random_uuid();
  donation_id uuid:=gen_random_uuid();
  refusal_id uuid:=gen_random_uuid();
  redemption_id uuid;
  replay_id uuid;
  request_id uuid:=gen_random_uuid();
  t jsonb;
begin
  begin
    insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
      (donor,'test-donor-'||donor||'@example.test','{"display_name":"Doador teste"}',now()),
      (outsider,'test-other-'||outsider||'@example.test','{"display_name":"Outro teste"}',now()),
      (manager,'test-staff-'||manager||'@example.test','{"display_name":"Equipe teste"}',now());
    insert into auth.sessions(id,user_id,created_at,updated_at) values
      (ds,donor,now(),now()),(os,outsider,now(),now()),(ms,manager,now(),now());
    update public.profiles set role='admin' where id=manager;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'session_id',ms,'role','authenticated')::text,true);
    perform public.moda_save_catalog('points','{"id":"test-point","name":"Local fictício","city":"Barueri","state":"SP","active":true}');
    perform public.moda_save_catalog('partners','{"id":"test-partner","name":"Parceiro fictício","active":true}');
    perform public.moda_save_catalog('rewards','{"id":"test-reward","name":"Vale fictício","amount":50,"cost":500,"stock":2,"active":true,"partner_id":"test-partner"}');
    t:=public.moda_read('admin','{}');
    if not (t ? 'audit') then raise exception 'Admin sem auditoria'; end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',donor,'session_id',ds,'role','authenticated')::text,true);
    perform public.moda_write('donate',jsonb_build_object('id',donation_id,'category','Camisetas','condition','Bom','quantity',30,'point','test-point'));
    perform public.moda_write('donate',jsonb_build_object('id',refusal_id,'category','Camisetas','condition','Bom','quantity',1,'point','test-point'));
    begin
      perform public.moda_write('transition',jsonb_build_object('id',donation_id,'target','received'));
      raise exception 'Doador alterou status de recebimento';
    exception when insufficient_privilege then null;
    end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',os,'role','authenticated')::text,true);
    begin
      perform public.moda_read('donation',jsonb_build_object('id',donation_id));
      raise exception 'Doador leu registro alheio';
    exception when no_data_found then null;
    end;
    begin
      perform public.moda_save_catalog('points','{"id":"test-point","name":"Alteração sem autorização","city":"Barueri","state":"SP","active":true}');
      raise exception 'Doador escreveu no catálogo';
    exception when insufficient_privilege then null;
    end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'session_id',ms,'role','authenticated')::text,true);
    perform public.moda_write('transition',jsonb_build_object('id',donation_id,'target','received'));
    perform public.moda_write('transition',jsonb_build_object('id',donation_id,'target','approved'));
    perform public.moda_write('transition',jsonb_build_object('id',refusal_id,'target','received'));
    perform public.moda_write('transition',jsonb_build_object('id',refusal_id,'target','rejected','reason','Recusa fictícia'));
    begin
      perform public.moda_write('transition',jsonb_build_object('id',donation_id,'target','approved'));
      raise exception 'Aprovação repetida foi aceita' using errcode='XX000';
    exception when raise_exception then null;
    end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',donor,'session_id',ds,'role','authenticated')::text,true);
    select (public.moda_write('redeem',jsonb_build_object('reward','test-reward','request',request_id))#>>'{}')::uuid into redemption_id;
    select (public.moda_write('redeem',jsonb_build_object('reward','test-reward','request',request_id))#>>'{}')::uuid into replay_id;
    t:=public.moda_legacy_wallet(redemption_id);
    if coalesce(t->>'code','') !~ '^VCH-[0-9A-F]{20} then raise exception 'Repetição gerou outro resgate'; end if;
    begin
      perform public.moda_write('redeem',jsonb_build_object('reward','test-reward','request',gen_random_uuid()));
      raise exception 'Resgate com saldo insuficiente foi aceito' using errcode='XX000';
    exception when raise_exception then null;
    end;
    t:=public.moda_read('dashboard','{}');
    if t#>>'{overview,balance}'<>'100' or jsonb_array_length(t->'ledger')<>2 then raise exception 'Saldo ou extrato incorreto'; end if;
    if (select stock from public.rewards where id='test-reward')<>1 then raise exception 'Estoque incorreto'; end if;
    if has_table_privilege('anon','public.profiles','select') or has_table_privilege('authenticated','public.profiles','update') then
      raise exception 'Tabela privada com privilégio direto indevido';
    end if;
    if has_function_privilege('anon','public.moda_write(text,jsonb)','execute') then raise exception 'Mutação anônima indevida'; end if;
    raise sqlstate 'Z9001';
  exception when sqlstate 'Z9001' then
    null;
  end;
end
$checks$;
select 'passed' as transactional_integration,
  not exists(select 1 from auth.users where email like 'test-%@example.test') as fixtures_removed;

 then raise exception 'Voucher automático ausente'; end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'session_id',os,'role','authenticated')::text,true);
    begin
      perform public.moda_legacy_wallet(redemption_id);
      raise check_violation;
    exception when no_data_found then null;
    end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',donor,'session_id',ds,'role','authenticated')::text,true);
    if redemption_id is distinct from replay_id then raise exception 'Repetição gerou outro resgate'; end if;
    begin
      perform public.moda_write('redeem',jsonb_build_object('reward','test-reward','request',gen_random_uuid()));
      raise exception 'Resgate com saldo insuficiente foi aceito' using errcode='XX000';
    exception when raise_exception then null;
    end;
    t:=public.moda_read('dashboard','{}');
    if t#>>'{overview,balance}'<>'100' or jsonb_array_length(t->'ledger')<>2 then raise exception 'Saldo ou extrato incorreto'; end if;
    if (select stock from public.rewards where id='test-reward')<>1 then raise exception 'Estoque incorreto'; end if;
    if has_table_privilege('anon','public.profiles','select') or has_table_privilege('authenticated','public.profiles','update') then
      raise exception 'Tabela privada com privilégio direto indevido';
    end if;
    if has_function_privilege('anon','public.moda_write(text,jsonb)','execute') then raise exception 'Mutação anônima indevida'; end if;
    raise sqlstate 'Z9001';
  exception when sqlstate 'Z9001' then
    null;
  end;
end
$checks$;
select 'passed' as transactional_integration,
  not exists(select 1 from auth.users where email like 'test-%@example.test') as fixtures_removed;

