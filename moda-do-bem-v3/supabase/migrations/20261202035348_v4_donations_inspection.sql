-- Aditiva. As solicitações anteriores continuam usando o modelo e os créditos originais.
create table moda_private.v4_schools (
  id uuid primary key default gen_random_uuid(), name text not null, active boolean not null
);
create table moda_private.v4_point_policy (
  point text primary key references public.collection_points(id), school uuid references moda_private.v4_schools(id),
  max_pieces int not null check(max_pieces between 1 and 30), social boolean not null, recycling boolean not null,
  instructions text not null
);
create table moda_private.v4_point_members (
  user_id uuid references public.profiles(id) on delete cascade, point text references public.collection_points(id),
  role text check(role in ('inspector','school_manager','logistics')), active boolean not null, primary key(user_id,point,role)
);
create index v4_point_members_scope on moda_private.v4_point_members(point,role,active);
create table moda_private.v4_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade, last_point text not null references public.collection_points(id)
);
create table moda_private.v4_favorites (
  user_id uuid references public.profiles(id) on delete cascade, point text references public.collection_points(id), primary key(user_id,point)
);
create table moda_private.v4_donation_items (
  donation_id uuid references public.donations(id), position int check(position>=0),
  category text not null references public.categories(id), condition text not null,
  destination text not null check(destination in ('social','recycling')), quantity int not null check(quantity between 1 and 30),
  unit_points int not null check(unit_points>=0), rule_version text not null, primary key(donation_id,position)
);
create table moda_private.v4_recycling_rates (
  category text primary key references public.categories(id), unit_points int not null check(unit_points between 0 and 1000000),
  version text not null, enabled boolean not null
);
create table moda_private.v4_inspections (
  donation_id uuid primary key references public.donations(id), actor uuid references public.profiles(id) on delete set null,
  result text not null check(result in ('approved','partial','rejected')), reason text not null,
  awarded int not null check(awarded>=0), inspected_at timestamptz not null default now()
);
create table moda_private.v4_inspection_items (
  donation_id uuid references moda_private.v4_inspections(donation_id), position int check(position>=0),
  category text not null references public.categories(id), condition text not null,
  destination text not null check(destination in ('social','recycling')), quantity int not null check(quantity between 0 and 30),
  reason text not null, unit_points int not null check(unit_points>=0), rule_version text not null, primary key(donation_id,position)
);
create table moda_private.v4_disputes (
  id uuid primary key default gen_random_uuid(), donation_id uuid not null references public.donations(id),
  opened_by uuid references public.profiles(id) on delete set null, reason text not null,
  status text not null default 'open' check(status in ('open','upheld','dismissed')),
  resolution text, resolved_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index v4_disputes_open on moda_private.v4_disputes(donation_id) where status='open';

do $$
declare n text;
begin
  foreach n in array array['v4_schools','v4_point_policy','v4_point_members','v4_preferences','v4_favorites','v4_donation_items',
    'v4_recycling_rates','v4_inspections','v4_inspection_items','v4_disputes'] loop
    execute format('alter table moda_private.%I enable row level security',n);
    execute format('revoke all on moda_private.%I from public, anon, authenticated',n);
  end loop;
end;
$$;

create function moda_private.v4_point_allowed(actor uuid, location text, access_role text) returns boolean
language sql stable set search_path='' as $$
  select exists(select 1 from moda_private.v4_point_members m where m.user_id=actor and m.point=location and m.role=access_role and m.active)
$$;

create function moda_private.v4_groups(donation_row public.donations) returns jsonb language sql stable set search_path='' as $$
  select coalesce((select jsonb_agg(to_jsonb(i) - 'donation_id' order by i.position) from moda_private.v4_donation_items i where i.donation_id=donation_row.id),
    jsonb_build_array(jsonb_build_object('position',0,'category',donation_row.category,'condition',donation_row.condition,'quantity',donation_row.quantity,
    'destination','social','unit_points',donation_row.estimated/donation_row.quantity,'rule_version','legado')))
$$;

create function moda_private.v4_inspection_detail(ref uuid) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('result',i.result,'reason',i.reason,'awarded',i.awarded,'inspected_at',i.inspected_at,
    'items',(select jsonb_agg(to_jsonb(irow) - 'donation_id' order by irow.position) from moda_private.v4_inspection_items irow where irow.donation_id=ref))
  from moda_private.v4_inspections i where i.donation_id=ref
$$;

create function moda_private.v4_group_score(item jsonb, location text, original jsonb default null) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  way text:=item->>'destination'; condition text:=item->>'condition';
  quantity int:=(item->>'quantity')::int; category public.categories; rate moda_private.v4_recycling_rates;
  policy moda_private.v4_point_policy; same_rule boolean;
begin
  select * into category from public.categories c where c.id=item->>'category';
  same_rule := original is not null and original->>'category'=item->>'category'
    and original->>'condition'=condition and original->>'destination'=way;
  if category.id is null or (not category.active and not same_rule) then raise exception 'Categoria indisponível.'; end if;
  if way not in ('social','recycling') or way is null or condition is null or quantity is null or quantity not between 0 and 30
    or condition not in ('Ruim','Regular','Bom','Ótimo','Inadequado para uso')
    or (way='social' and condition='Inadequado para uso') then raise exception 'Confira as roupas e a destinação.'; end if;
  select * into policy from moda_private.v4_point_policy p where p.point=location;
  if quantity>0 and ((way='social' and not coalesce(policy.social,true)) or
    (way='recycling' and not coalesce(policy.recycling,false)) or
    (policy.school is not null and not exists(select 1 from moda_private.v4_schools s where s.id=policy.school and s.active))) then
    raise exception 'Este ponto não aceita a destinação selecionada.';
  end if;
  if same_rule then return item || jsonb_build_object('unit_points',original->'unit_points','rule_version',original->'rule_version'); end if;
  if way='social' then
    return item || jsonb_build_object('unit_points',(category.rates->>condition)::int,'rule_version','social-'||md5(category.rates::text));
  end if;
  select * into rate from moda_private.v4_recycling_rates r where r.category=category.id and r.enabled;
  return item || jsonb_build_object('unit_points',coalesce(rate.unit_points,0),'rule_version',coalesce(rate.version,'reciclagem-desativada'));
end;
$$;

create function moda_private.v4_protect_donation() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status<>old.status and new.status<>'cancelled' and
     exists(select 1 from moda_private.v4_donation_items i where i.donation_id=old.id) and
     current_setting('moda.v4_review',true) is distinct from old.id::text then
    raise exception 'Use o portal de fiscalização para esta solicitação.';
  end if;
  if new.status='approved' and old.status<>new.status and old.user_id=auth.uid() then
    raise insufficient_privilege using message='Você não pode fiscalizar a própria doação.';
  end if;
  return new;
end;
$$;
create trigger v4_guard_donation before update of status on public.donations
  for each row execute function moda_private.v4_protect_donation();

create function moda_private.v4_dispatch(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
<<v4>>
declare a public.profiles := moda_private.actor();
  d public.donations; p public.collection_points; first_group jsonb; raw jsonb; item jsonb;
  originals jsonb; old_item jsonb; items jsonb:='[]'; count_groups int; index_no int:=0; total int:=0; points int:=0;
  maximum int; quantity int; id uuid; point_key text; operation text; state text; reason text; item_reason text;
  partial boolean:=false; manager boolean; existing_dispute moda_private.v4_disputes; result jsonb;
begin
  if a.id is null then raise insufficient_privilege; end if;
  manager:=a.role in ('admin','superadmin');
  if op='roles' then
    return coalesce((select jsonb_agg(jsonb_build_object('point',m.point,'role',m.role)) from moda_private.v4_point_members m where m.user_id=a.id and m.active),'[]');
  elsif op='options' then
    return jsonb_build_object('categories',moda_private.catalog(false)->'categories',
      'points',coalesce((select jsonb_agg((to_jsonb(x)-'combined_instructions')||jsonb_build_object('instructions',x.combined_instructions) order by x.last desc,x.favorite desc,x.name) from (
        select p2.*,coalesce(k.max_pieces,30) as max_pieces,coalesce(k.social,true) as social,coalesce(k.recycling,false) as recycling,
          concat_ws(' · ',p2.instructions,nullif(k.instructions,'')) as combined_instructions,
          b.last_point=p2.id is true as last,exists(select 1 from moda_private.v4_favorites f where f.user_id=a.id and f.point=p2.id) as favorite
        from public.collection_points p2 left join moda_private.v4_point_policy k on k.point=p2.id
          left join moda_private.v4_preferences b on b.user_id=a.id
        where p2.active and (coalesce(k.social,true) or coalesce(k.recycling,false)) and
          (k.school is null or exists(select 1 from moda_private.v4_schools s where s.id=k.school and s.active))
      ) x),'[]'),
      'recycling',coalesce((select jsonb_agg(jsonb_build_object('category',r.category,'unit_points',r.unit_points))
        from moda_private.v4_recycling_rates r where r.enabled),'[]'));
  elsif op='favorite' then
    point_key:=args->>'point';
    if not exists(select 1 from public.collection_points cp where cp.id=point_key and cp.active) then raise no_data_found using message='Ponto indisponível.'; end if;
    if (args->>'active')::boolean then insert into moda_private.v4_favorites values(a.id,point_key) on conflict do nothing;
    else delete from moda_private.v4_favorites f where f.user_id=a.id and f.point=point_key;
    end if;
  elsif op='create' then
    id:=(args->>'id')::uuid;
    perform pg_advisory_xact_lock(hashtextextended(id::text,0));
    select * into d from public.donations x where x.id=v4.id;
    if d.id is not null then
      if d.user_id is distinct from a.id then raise insufficient_privilege; end if;
      return to_jsonb(id);
    end if;
    select * into p from public.collection_points where active and public.collection_points.id=args->>'point';
    if p.id is null then raise exception 'Selecione um ponto de coleta disponível.'; end if;
    if nullif(args->>'campaign','') is not null and not exists(select 1 from public.campaigns c where c.id=args->>'campaign' and c.active and
      current_date between c.starts_at and c.ends_at and (c.point_id is null or c.point_id=p.id)) then raise exception 'Campanha indisponível.'; end if;
    raw:=args->'items';
    if jsonb_typeof(raw) is distinct from 'array' then raise exception 'Inclua os grupos de roupas.'; end if;
    count_groups:=jsonb_array_length(raw);
    if count_groups not between 1 and 12 then raise exception 'Inclua de 1 a 12 grupos.'; end if;
    if exists(select 1 from jsonb_array_elements(raw) as entry(item_in) where coalesce((item_in->>'quantity')::int,0) not between 1 and 30) then
      raise exception 'Informe quantidades válidas.';
    end if;
    for item in select jsonb_build_object('category',x->>'category','condition',x->>'condition','destination',x->>'destination',
      'quantity',sum((x->>'quantity')::int)) from jsonb_array_elements(raw) x group by x->>'category',x->>'condition',x->>'destination'
      order by x->>'category',x->>'condition',x->>'destination' loop
      item:=moda_private.v4_group_score(item,p.id);
      items:=items||jsonb_build_array(item);
      quantity:=(item->>'quantity')::int;
      total:=total+quantity; points:=points+quantity*(item->>'unit_points')::int;
    end loop;
    select coalesce((select m.max_pieces from moda_private.v4_point_policy m where m.point=p.id),30) into maximum;
    if total not between 1 and maximum then raise exception 'A quantidade supera o limite do ponto.'; end if;
    first_group:=items->0;
    if args->>'image_key' is not null and (args->>'image_key' <> a.id::text||'/donations/'||id::text or not exists(
      select 1 from storage.objects f where f.bucket_id='moda-private' and f.name=args->>'image_key')) then
      raise exception 'Imagem inválida.' using errcode='22023';
    end if;
    insert into public.donations(id,user_id,protocol,category,condition,quantity,point,campaign,estimated,image_key)
      values(id,a.id,'MDB-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,20)),first_group->>'category',
        case first_group->>'condition' when 'Inadequado para uso' then 'Ruim' else first_group->>'condition' end,
        total,p.id,nullif(args->>'campaign',''),points,args->>'image_key');
    insert into moda_private.v4_donation_items
      select id,(n-1)::int,g->>'category',g->>'condition',g->>'destination',(g->>'quantity')::int,(g->>'unit_points')::int,g->>'rule_version'
      from jsonb_array_elements(items) with ordinality s(g,n);
    insert into moda_private.v4_preferences values(a.id,p.id) on conflict(user_id) do update set last_point=excluded.last_point;
    insert into public.donation_history(donation_id,actor,status) values(id,a.id,'pending');
    perform moda_private.notify(a.id,'Doação registrada','Apresente o código no ponto de coleta.','/doacoes/'||id);
    return to_jsonb(id);
  elsif op='queue' then
    if not exists(select 1 from moda_private.v4_point_members m where m.user_id=a.id and m.active and m.role in ('inspector','school_manager')) then
      raise insufficient_privilege using message='Seu perfil ainda não tem um ponto autorizado.';
    end if;
    return coalesce((select jsonb_agg(to_jsonb(q) order by q.updated_at desc) from (
      select arow.id,arow.protocol,arow.status,arow.quantity,arow.point,arow.created_at,arow.updated_at,cp.name as point_name,i.result
      from public.donations arow join public.collection_points cp on cp.id=arow.point
      left join moda_private.v4_inspections i on i.donation_id=arow.id
      where exists(select 1 from moda_private.v4_point_members m where m.user_id=a.id and m.point=arow.point and m.active and m.role in ('inspector','school_manager'))
      order by arow.updated_at desc limit 100) q),'[]');
  elsif op in ('find','finalize') then
    select * into d from public.donations r where r.protocol=args->>'code' for update;
    if d.id is null or not moda_private.v4_point_allowed(a.id,d.point,'inspector') then
      raise no_data_found using message='Solicitação não encontrada neste ponto.';
    end if;
    originals:=moda_private.v4_groups(d);
    if op='find' then return jsonb_build_object('protocol',d.protocol,'point',d.point,'status',d.status,'estimated',d.estimated,
      'items',originals,'inspection',moda_private.v4_inspection_detail(d.id),'canFinalize',d.user_id is distinct from a.id); end if;
    if d.user_id=a.id then raise insufficient_privilege using message='Você não pode fiscalizar a própria doação.'; end if;
    if d.status not in ('pending','received','reviewing') or exists(select 1 from moda_private.v4_inspections i where i.donation_id=d.id) then
      raise exception 'Esta solicitação já foi finalizada.';
    end if;
    raw:=args->'items';
    if jsonb_typeof(raw) is distinct from 'array' or jsonb_array_length(raw)<>jsonb_array_length(originals) then raise exception 'Confira todos os grupos.'; end if;
    for item in select value from jsonb_array_elements(raw) loop
      old_item:=originals->index_no;
      item:=moda_private.v4_group_score(item,d.point,old_item);
      quantity:=(item->>'quantity')::int;
      item_reason:=left(btrim(coalesce(item->>'reason','')),300);
      if (item->>'category' is distinct from old_item->>'category' or item->>'condition' is distinct from old_item->>'condition' or
        item->>'destination' is distinct from old_item->>'destination' or quantity<>(old_item->>'quantity')::int)
        and length(item_reason)<3 then raise exception 'Informe o motivo de cada divergência.'; end if;
      items:=items||jsonb_build_array(item||jsonb_build_object('reason',item_reason));
      partial:=partial or quantity<(old_item->>'quantity')::int;
      total:=total+quantity; points:=points+quantity*(item->>'unit_points')::int;
      index_no:=index_no+1;
    end loop;
    select coalesce((select m.max_pieces from moda_private.v4_point_policy m where m.point=d.point),30) into maximum;
    if total>maximum then raise exception 'O total aprovado supera o limite do ponto.'; end if;
    reason:=left(btrim(coalesce(args->>'reason','')),300);
    state:=case when total=0 then 'rejected' when partial then 'partial' else 'approved' end;
    if state<>'approved' and length(reason)<3 then raise exception 'Informe a justificativa geral da fiscalização.'; end if;
    insert into moda_private.v4_inspections(donation_id,actor,result,reason,awarded) values(d.id,a.id,state,reason,points);
    insert into moda_private.v4_inspection_items
      select d.id,(n-1)::int,g->>'category',g->>'condition',g->>'destination',(g->>'quantity')::int,
        g->>'reason',(g->>'unit_points')::int,g->>'rule_version' from jsonb_array_elements(items) with ordinality s(g,n);
    operation:=case when total=0 then 'rejected' else 'approved' end;
    perform set_config('moda.v4_review',d.id::text,true);
    update public.donations target_row set status=operation,quantity=case when total=0 then d.quantity else total end,
      awarded=points,reason=nullif(v4.reason,''),updated_at=now() where target_row.id=d.id;
    if d.status='pending' then insert into public.donation_history(donation_id,actor,status) values(d.id,a.id,'received'); end if;
    insert into public.donation_history(donation_id,actor,status,note) values(d.id,a.id,operation,reason);
    if points>0 and d.user_id is not null then
      insert into public.points_ledger(user_id,amount,source,source_id) values(d.user_id,points,'donation',d.id);
      update public.profiles target_row set points=target_row.points+v4.points where target_row.id=d.user_id;
    end if;
    insert into public.audit_log(actor,action,entity,entity_id,change) values(a.id,state,'inspection',d.id::text,jsonb_build_object('awarded',points));
    perform moda_private.notify(d.user_id,'Fiscalização concluída','Confira o resultado no histórico.','/doacoes/'||d.id);
    return jsonb_build_object('result',state,'awarded',points);
  elsif op in ('detail','dispute') then
    select * into d from public.donations r where r.id=(args->>'id')::uuid;
    if d.id is null or (d.user_id is distinct from a.id and (op='dispute' or not manager)) then
      raise no_data_found using message='Solicitação não encontrada.';
    end if;
    if op='detail' then
      select to_jsonb(s) - array['opened_by','resolved_by'] into result from moda_private.v4_disputes s
        where s.donation_id=d.id order by s.created_at desc limit 1;
      return jsonb_build_object('items',moda_private.v4_groups(d),'inspection',moda_private.v4_inspection_detail(d.id),'dispute',result);
    end if;
    if not exists(select 1 from moda_private.v4_inspections i where i.donation_id=d.id) then raise no_data_found using message='Fiscalização não encontrada.'; end if;
    reason:=left(btrim(coalesce(args->>'reason','')),300);
    if length(reason)<3 then raise exception 'Descreva a divergência.'; end if;
    insert into moda_private.v4_disputes(donation_id,opened_by,reason) values(d.id,a.id,reason);
  elsif op='resolve' then
    if not manager then raise insufficient_privilege; end if;
    id:=(args->>'id')::uuid;
    select * into existing_dispute from moda_private.v4_disputes s where s.id=v4.id and s.status='open' for update;
    if existing_dispute.id is null then raise no_data_found; end if;
    state:=args->>'outcome'; reason:=left(btrim(coalesce(args->>'reason','')),300);
    if coalesce(state,'') not in ('upheld','dismissed') or length(reason)<3 then raise exception 'Informe a decisão e a justificativa.'; end if;
    update moda_private.v4_disputes s set status=state,resolution=v4.reason,resolved_by=a.id,resolved_at=now() where s.id=v4.id;
    insert into public.audit_log(actor,action,entity,entity_id,change) values(a.id,state,'dispute',id::text,jsonb_build_object('resolution',reason));
    perform moda_private.notify(existing_dispute.opened_by,'Contestação analisada',reason,'/doacoes/'||existing_dispute.donation_id);
  elsif op='admin' then
    if not manager then raise insufficient_privilege; end if;
    return jsonb_build_object(
      'schools',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from moda_private.v4_schools order by name limit 100) x),'[]'),
      'points',coalesce((select jsonb_agg(to_jsonb(x)) from (select cp.id,cp.name from public.collection_points cp order by name limit 100) x),'[]'),
      'members',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from moda_private.v4_point_members order by point limit 100) x),'[]'),
      'policies',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from moda_private.v4_point_policy order by point limit 100) x),'[]'),
      'rates',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from moda_private.v4_recycling_rates order by category limit 100) x),'[]'),
      'disputes',coalesce((select jsonb_agg(to_jsonb(x)) from (select s.id,s.reason,s.created_at,dr.protocol from moda_private.v4_disputes s
        join public.donations dr on dr.id=s.donation_id where s.status='open' order by s.created_at limit 100) x),'[]'));
  elsif op='save' then
    operation:=args->>'kind'; raw:=args->'data';
    if not manager or operation in ('member','recycling') and a.role<>'superadmin' then raise insufficient_privilege; end if;
    point_key:=raw->>'point';
    if operation='school' then
      id:=coalesce(nullif(raw->>'id','')::uuid,gen_random_uuid());
      reason:=left(btrim(coalesce(raw->>'name','')),100);
      if length(reason)<3 then raise exception 'Informe o nome da escola.'; end if;
      insert into moda_private.v4_schools values(id,reason,coalesce(raw->>'active'='1',false))
        on conflict(id) do update set name=excluded.name,active=excluded.active;
    elsif operation='policy' then
      reason:=left(btrim(coalesce(raw->>'instructions','')),300);
      if raw->>'recycling'='1' and length(reason)<3 then raise exception 'Informe os critérios aceitos para reciclagem.'; end if;
      insert into moda_private.v4_point_policy values(point_key,nullif(raw->>'school','')::uuid,(raw->>'max_pieces')::int,
        coalesce(raw->>'social'='1',false),coalesce(raw->>'recycling'='1',false),reason)
        on conflict(point) do update set school=excluded.school,max_pieces=excluded.max_pieces,social=excluded.social,
          recycling=excluded.recycling,instructions=excluded.instructions;
    elsif operation='member' then
      id:=(raw->>'user_id')::uuid;
      if id=a.id then raise insufficient_privilege using message='Você não pode elevar seu acesso.'; end if;
      insert into moda_private.v4_point_members values(id,point_key,raw->>'role',coalesce(raw->>'active'='1',false))
        on conflict(user_id,point,role) do update set active=excluded.active;
    elsif operation='recycling' then
      reason:=left(btrim(coalesce(raw->>'reason','')),300);
      if length(reason)<3 then raise exception 'Registre a autorização da regra.'; end if;
      point_key:=raw->>'category';
      insert into moda_private.v4_recycling_rates values(point_key,(raw->>'points')::int,'reciclagem-'||gen_random_uuid(),coalesce(raw->>'active'='1',false))
        on conflict(category) do update set unit_points=excluded.unit_points,version=excluded.version,enabled=excluded.enabled;
    else raise no_data_found;
    end if;
    insert into public.audit_log(actor,action,entity,entity_id,change) values(a.id,'saved','v4_'||operation,
      coalesce(id::text,point_key),raw - 'csrf');
  else
    raise no_data_found using message='Operação desconhecida.';
  end if;
  return 'true'::jsonb;
end;
$$;

revoke all on function moda_private.v4_point_allowed(uuid,text,text), moda_private.v4_groups(public.donations),
  moda_private.v4_inspection_detail(uuid), moda_private.v4_group_score(jsonb,text,jsonb), moda_private.v4_protect_donation(),
  moda_private.v4_dispatch(text,jsonb) from public, anon, authenticated;
grant execute on function moda_private.v4_dispatch(text,jsonb) to authenticated;
create function public.moda_v4(op text, args jsonb default '{}') returns jsonb language sql set search_path='' as $$
  select moda_private.v4_dispatch(op,args)
$$;
revoke all on function public.moda_v4(text,jsonb) from public, anon, authenticated;
grant execute on function public.moda_v4(text,jsonb) to authenticated;
