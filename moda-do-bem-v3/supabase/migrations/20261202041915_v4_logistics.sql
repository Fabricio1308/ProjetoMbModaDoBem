create table moda_private.v4_collectors (
  id uuid primary key default gen_random_uuid(), point text not null references public.collection_points(id), name text not null,
  destination text not null check(destination in ('social','recycling')), capacity int not null check(capacity>0),
  unit text not null check(unit in ('l','kg','m3')), threshold int not null check(threshold between 1 and 100),
  occupancy int not null default 0 check(occupancy between 0 and 100),
  status text not null check(status in ('active','maintenance','inactive')), updated_at timestamptz not null default now()
);
create index v4_collectors_point on moda_private.v4_collectors(point,status);
create table moda_private.v4_collector_events (
  id uuid primary key default gen_random_uuid(), collector uuid not null references moda_private.v4_collectors(id),
  actor uuid references public.profiles(id) on delete set null, kind text not null, value int, note text not null, created_at timestamptz not null default now()
);
create index v4_collector_history on moda_private.v4_collector_events(collector,created_at desc);
create table moda_private.v4_destinations (
  id uuid primary key default gen_random_uuid(), name text not null, kind text not null, region text not null, criteria text not null,
  address text not null, contact text not null, document text not null, social boolean not null, recycling boolean not null, active boolean not null
);
create table moda_private.v4_pickups (
  id uuid primary key default gen_random_uuid(), collector uuid not null references moda_private.v4_collectors(id),
  actor uuid references public.profiles(id) on delete set null, occupancy int not null check(occupancy between 0 and 100),
  priority text not null check(priority in ('routine','urgent')), reason text not null, status text not null
    check(status in ('requested','reviewing','scheduled','collecting','collected','cancelled')),
  operator uuid references public.profiles(id) on delete set null, schedule date, carrier text, route text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), collected_at timestamptz
);
create unique index v4_one_pickup on moda_private.v4_pickups(collector) where status in ('requested','reviewing','scheduled','collecting');
create index v4_pickup_operator on moda_private.v4_pickups(operator,status,updated_at);
create table moda_private.v4_batches (
  id uuid primary key default gen_random_uuid(), destination_id uuid not null references moda_private.v4_destinations(id),
  modality text not null check(modality in ('social','recycling')), estimated_pieces int not null check(estimated_pieces>=0),
  gross_g int not null check(gross_g>0), tare_g int not null check(tare_g>=0 and gross_g>tare_g),
  status text not null check(status in ('weighed','transit','delivered')), proof text not null, delivered_pieces int check(delivered_pieces>=0),
  delivered_g int check(delivered_g>0), created_at timestamptz not null default now(), delivered_at timestamptz
);
create table moda_private.v4_batch_pickups (
  batch uuid not null references moda_private.v4_batches(id), pickup uuid primary key references moda_private.v4_pickups(id)
);
create index v4_batch_origins on moda_private.v4_batch_pickups(batch);

do $$
declare n text;
begin
  foreach n in array array['v4_collectors','v4_collector_events','v4_destinations','v4_pickups','v4_batches','v4_batch_pickups'] loop
    execute format('alter table moda_private.%I enable row level security',n);
    execute format('revoke all on moda_private.%I from public, anon, authenticated',n);
  end loop;
end;
$$;

create function moda_private.v4_between(v text, low int, high int) returns int
language plpgsql immutable set search_path='' as $$
declare n int;
begin
  if v is null or v !~ '^[0-9]{1,10}$' then raise exception 'Informe um número inteiro válido.'; end if;
  if v::bigint not between low and high then raise exception 'Número fora do limite.'; end if;
  n:=v::int;
  return n;
end;
$$;

create function moda_private.v4_required(v text, max_chars int) returns text
language plpgsql immutable set search_path='' as $$
declare t text:=left(btrim(coalesce(v,'')),max_chars);
begin
  if length(t)<3 then raise exception 'Preencha a informação obrigatória.'; end if;
  return t;
end;
$$;

create function moda_private.v4_read_logistics(actor uuid, manager boolean, filters jsonb) returns jsonb
language sql stable set search_path='' as $$
  with visible_collectors as (
    select c.*,cp.name as point_name,cp.city,cp.state,pol.school
    from moda_private.v4_collectors c join public.collection_points cp on cp.id=c.point
      left join moda_private.v4_point_policy pol on pol.point=cp.id
    where manager or moda_private.v4_point_allowed(actor,c.point,'inspector') or moda_private.v4_point_allowed(actor,c.point,'logistics')
    order by cp.name,c.name limit 300
  ), visible_pickups as (
    select p.*,c.point,c.destination,c.name as collector_name,c.city,c.state,c.school,b.batch
      from moda_private.v4_pickups p join visible_collectors c on p.collector=c.id
      left join moda_private.v4_batch_pickups b on b.pickup=p.id
    where (manager or p.operator=actor or moda_private.v4_point_allowed(actor,c.point,'inspector')) and
      (nullif(filters->>'region','') is null or strpos(lower(c.city||' '||c.state),lower(filters->>'region'))>0) and
      (nullif(filters->>'school','') is null or c.school::text=filters->>'school') and
      (nullif(filters->>'modality','') is null or c.destination=filters->>'modality') and
      (nullif(filters->>'priority','') is null or p.priority=filters->>'priority')
    order by p.created_at desc limit 500
  ), visible_batches as (
    select b.*,d.name as recipient from moda_private.v4_batches b join moda_private.v4_destinations d on d.id=b.destination_id
      where manager or not exists(select 1 from moda_private.v4_batch_pickups bp join moda_private.v4_pickups p on p.id=bp.pickup
         join moda_private.v4_collectors c on c.id=p.collector where bp.batch=b.id and
         (p.operator is distinct from actor or not moda_private.v4_point_allowed(actor,c.point,'logistics')))
    order by b.created_at desc limit 100
  )
  select jsonb_build_object(
    'admin',manager,
    'collectors',coalesce((select jsonb_agg(to_jsonb(c)) from visible_collectors c),'[]'),
    'pickups',coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from visible_pickups p),'[]'),
    'batches',coalesce((select jsonb_agg(to_jsonb(b) order by b.created_at desc) from visible_batches b),'[]'),
    'history',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'events',coalesce(
      (select jsonb_agg(to_jsonb(e) order by e.created_at desc) from (select kind,value,note,created_at from moda_private.v4_collector_events x
        where x.collector=c.id order by created_at desc limit 12) e),'[]'))) from visible_collectors c),'[]'),
    'points',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name) from public.collection_points p where manager and p.active),'[]'),
    'schools',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name) from moda_private.v4_schools s where manager and s.active),'[]'),
    'destinations',coalesce((select jsonb_agg(case when manager then to_jsonb(d) else
      jsonb_build_object('id',d.id,'name',d.name,'social',d.social,'recycling',d.recycling) end order by d.name)
      from moda_private.v4_destinations d where manager or d.active),'[]')
  )
$$;

create function moda_private.v4_logistics_dispatch(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
<<logic>>
declare
  a public.profiles:=moda_private.actor(); manager boolean:=a.role in ('admin','superadmin');
  data jsonb:=args->'data'; ref uuid; operation text:=args->>'kind'; next_state text;
  c moda_private.v4_collectors; p moda_private.v4_pickups; b moda_private.v4_batches; d moda_private.v4_destinations;
  staff_id uuid; place text; modality text; ids uuid[]; k uuid; observed int; gross int; tare int; pieces int;
  message text; memo text:=left(btrim(coalesce(data->>'note','')),300); schedule_date date;
begin
  if a.id is null then raise insufficient_privilege; end if;
  if op='read' then
    if not manager and not exists(select 1 from moda_private.v4_point_members m where m.user_id=a.id and m.active and m.role in ('inspector','logistics')) then raise insufficient_privilege; end if;
    return moda_private.v4_read_logistics(a.id,manager,args);
  elsif op<>'write' or op is null then raise no_data_found; end if;
  ref:=coalesce(nullif(data->>'id','')::uuid,gen_random_uuid());
  next_state:=data->>'state';
  if operation='collector' then
    if not manager then raise insufficient_privilege; end if;
    place:=data->>'point'; modality:=data->>'modality';
    if coalesce(modality,'') not in ('social','recycling') or coalesce(next_state,'') not in ('active','maintenance','inactive') or
      coalesce(data->>'unit','') not in ('kg','l','m3') then raise exception 'Confira a configuração do coletor.'; end if;
    select * into c from moda_private.v4_collectors x where x.id=ref for update;
    if c.id is not null and (c.point is distinct from place or c.destination<>modality) then raise exception 'Ponto e modalidade preservam o histórico.'; end if;
    insert into moda_private.v4_collectors(id,point,name,destination,capacity,unit,threshold,status)
      values(ref,place,moda_private.v4_required(data->>'name',100),modality,moda_private.v4_between(data->>'capacity',1,1000000),
        data->>'unit',moda_private.v4_between(data->>'threshold',1,100),next_state)
      on conflict(id) do update set name=excluded.name, capacity=excluded.capacity,unit=excluded.unit,threshold=excluded.threshold,
        status=excluded.status,updated_at=now();
    insert into moda_private.v4_collector_events(collector,actor,kind,note) values(ref,a.id,'configuração',memo);
  elsif operation in ('occupancy','pickup') then
    select * into c from moda_private.v4_collectors x where x.id=ref for update;
    if c.id is null or not(manager or moda_private.v4_point_allowed(a.id,c.point,'inspector')) then raise no_data_found; end if;
    if c.status<>'active' then raise exception 'Coletor indisponível.'; end if;
    if operation='occupancy' then
      observed:=moda_private.v4_between(data->>'percent',0,100);
      update moda_private.v4_collectors x set occupancy=observed,updated_at=now() where x.id=ref;
      insert into moda_private.v4_collector_events(collector,actor,kind,value,note) values(ref,a.id,'ocupação estimada',observed,memo);
      if c.occupancy<c.threshold and observed>=c.threshold then message:=c.name||': '||observed||'% ocupado.'; end if;
    else
      message:=moda_private.v4_required(data->>'reason',300);
      if exists(select 1 from moda_private.v4_pickups x where x.collector=ref and x.status not in ('collected','cancelled'))
        then raise exception 'Já existe uma retirada em andamento.'; end if;
      insert into moda_private.v4_pickups(collector,actor,occupancy,priority,reason,status)
        values(ref,a.id,c.occupancy,data->>'priority',message,'requested');
      insert into moda_private.v4_collector_events(collector,actor,kind,note) values(ref,a.id,'retirada solicitada',message);
    end if;
    if message is not null then
      for staff_id in select x.id from public.profiles x where x.role in ('admin','superadmin') loop
        perform moda_private.notify(staff_id,case when operation='pickup' then 'Nova retirada solicitada' else 'Coletor em alerta' end,message,'/logistica');
      end loop;
    end if;
  elsif operation='movement' then
    select * into p from moda_private.v4_pickups x where x.id=ref for update;
    select * into c from moda_private.v4_collectors x where x.id=p.collector for update;
    if p.id is null or not(manager or p.operator=a.id and moda_private.v4_point_allowed(a.id,c.point,'logistics')) then raise no_data_found; end if;
    if not manager and coalesce(next_state,'') not in ('collecting','collected') then raise insufficient_privilege; end if;
    if not coalesce((p.status='requested' and next_state in ('reviewing','cancelled')) or
      (p.status='reviewing' and next_state in ('scheduled','cancelled')) or
      (p.status='scheduled' and next_state in ('collecting','cancelled')) or (p.status='collecting' and next_state='collected'),false)
      then raise exception 'Transição indisponível.'; end if;
    if next_state='scheduled' then
      staff_id:=(data->>'operator')::uuid;
      schedule_date:=(data->>'schedule')::date;
      if not moda_private.v4_point_allowed(staff_id,c.point,'logistics') or schedule_date is null then raise exception 'Informe data e operador vinculado.'; end if;
    elsif next_state='collected' then
      observed:=moda_private.v4_between(data->>'percent',0,100);
      update moda_private.v4_collectors x set occupancy=observed,updated_at=now() where x.id=c.id;
    end if;
    update moda_private.v4_pickups x set status=next_state,operator=coalesce(staff_id,x.operator),schedule=coalesce(schedule_date,x.schedule),
      carrier=case when next_state='scheduled' then left(data->>'carrier',120) else x.carrier end,
      route=case when next_state='scheduled' then left(data->>'route',120) else x.route end,
      updated_at=now(),collected_at=case when next_state='collected' then now() else null end where x.id=ref;
    insert into moda_private.v4_collector_events(collector,actor,kind,value,note) values(c.id,a.id,next_state,observed,memo);
  elsif operation='destination' then
    if not manager then raise insufficient_privilege; end if;
    if coalesce(data->>'type','') not in ('ong','charity','association','cooperative','recycler','other') or
      (coalesce(data->>'social','')<>'1' and coalesce(data->>'recycling','')<>'1') then raise exception 'Informe o tipo e a modalidade.'; end if;
    insert into moda_private.v4_destinations values(ref,moda_private.v4_required(data->>'name',150),data->>'type',left(coalesce(data->>'region',''),100),
      moda_private.v4_required(data->>'criteria',500),left(coalesce(data->>'address',''),200),left(coalesce(data->>'contact',''),160),
      left(coalesce(data->>'document',''),100),coalesce(data->>'social'='1',false),coalesce(data->>'recycling'='1',false),coalesce(data->>'active'='1',false))
      on conflict(id) do update set name=excluded.name,kind=excluded.kind,region=excluded.region,criteria=excluded.criteria,
        address=excluded.address,contact=excluded.contact,document=excluded.document,social=excluded.social,recycling=excluded.recycling,active=excluded.active;
  elsif operation='batch' then
    select array_agg(distinct key::uuid order by key::uuid) into ids from regexp_split_to_table(left(coalesce(data->>'pickups',''),2000),'[[:space:],]+') key where key<>'';
    if coalesce(cardinality(ids),0) not between 1 and 20 then raise exception 'Selecione de 1 a 20 retiradas.'; end if;
    foreach k in array ids loop
      select * into p from moda_private.v4_pickups x where x.id=k for update;
      select * into c from moda_private.v4_collectors x where x.id=p.collector;
      if p.id is null or p.status<>'collected' or not(manager or p.operator=a.id and moda_private.v4_point_allowed(a.id,c.point,'logistics')) or
        exists(select 1 from moda_private.v4_batch_pickups x where x.pickup=k) then raise exception 'Uma retirada está indisponível ou já pertence a um lote.'; end if;
      if modality is not null and modality<>c.destination then raise exception 'Separe lotes por modalidade.'; end if;
      modality:=c.destination;
    end loop;
    select * into d from moda_private.v4_destinations x where x.id=(data->>'destination')::uuid and x.active;
    if d.id is null or (modality='social' and not d.social) or (modality='recycling' and not d.recycling) then raise exception 'O destino não aceita a modalidade.'; end if;
    gross:=moda_private.v4_between(data->>'gross',1,1000000000);
    tare:=moda_private.v4_between(data->>'tare',0,gross-1);
    pieces:=moda_private.v4_between(data->>'pieces',0,1000000);
    insert into moda_private.v4_batches(id,destination_id,modality,estimated_pieces,gross_g,tare_g,status,proof)
      values(ref,d.id,modality,pieces,gross,tare,'weighed',left(coalesce(data->>'proof',''),300));
    insert into moda_private.v4_batch_pickups(batch,pickup) select ref,x from unnest(ids) x;
  elsif operation='batch_status' then
    select * into b from moda_private.v4_batches x where x.id=ref for update;
    if b.id is null or not manager and exists(select 1 from moda_private.v4_batch_pickups bp join moda_private.v4_pickups r on r.id=bp.pickup
      join moda_private.v4_collectors col on col.id=r.collector where bp.batch=ref and
      (r.operator is distinct from a.id or not moda_private.v4_point_allowed(a.id,col.point,'logistics'))) then raise no_data_found; end if;
    if b.status='weighed' and next_state='transit' then
      update moda_private.v4_batches x set status='transit' where x.id=ref;
    elsif b.status='transit' and next_state='delivered' then
      observed:=moda_private.v4_between(data->>'grams',1,1000000000); pieces:=moda_private.v4_between(data->>'pieces',0,1000000);
      message:=moda_private.v4_required(data->>'proof',300);
      update moda_private.v4_batches x set status='delivered',delivered_g=observed,delivered_pieces=pieces,delivered_at=now() where x.id=ref;
      insert into public.audit_log(actor,action,entity,entity_id,previous,change) values(a.id,'delivered','v4_batch',ref::text,
        jsonb_build_object('net',b.gross_g-b.tare_g,'estimated',b.estimated_pieces),jsonb_build_object('grams',observed,'pieces',pieces,'proof',message));
    else raise exception 'Transição indisponível.'; end if;
  else raise no_data_found; end if;
  insert into public.audit_log(actor,action,entity,entity_id,change) values(a.id,'updated','v4_logistics',ref::text,
    jsonb_build_object('operation',operation,'state',next_state));
  return to_jsonb(ref);
end;
$$;
revoke all on function moda_private.v4_between(text,int,int), moda_private.v4_required(text,int),
  moda_private.v4_read_logistics(uuid,boolean,jsonb), moda_private.v4_logistics_dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function moda_private.v4_logistics_dispatch(text,jsonb) to authenticated;
create function public.moda_v4_logistics(op text,args jsonb default '{}') returns jsonb language sql set search_path='' as $$
  select moda_private.v4_logistics_dispatch(op,args)
$$;
revoke all on function public.moda_v4_logistics(text,jsonb) from public,anon,authenticated;
grant execute on function public.moda_v4_logistics(text,jsonb) to authenticated;
