create table moda_private.v42_rates (category text primary key references public.categories(id), recycling int not null check(recycling between 0 and 1000000), social int not null check(social between 0 and 1000000));
create table moda_private.v42_donation_rules (donation_id uuid primary key references public.donations(id), rates jsonb not null);
alter table moda_private.v42_rates enable row level security;
alter table moda_private.v42_donation_rules enable row level security;
revoke all on moda_private.v42_rates,moda_private.v42_donation_rules from public,anon,authenticated;
alter table public.donations alter column condition drop not null;
alter table moda_private.v4_inspection_items add column origin_position int;
create temp table v42_seed(category text,label text,recycling int,social int) on commit drop;
insert into v42_seed values ('Camisetas','Camisetas',5,15),
('Calças','Calças',10,20),
('Moletons','Moletons',15,30),
('Vestidos','Vestidos',10,25),
('shorts-bermudas','Shorts e bermudas',5,15),
('casacos-jaquetas','Casacos e jaquetas',15,35),
('outras-roupas','Outras roupas',5,10);
insert into public.categories(id,label,active,rates) select category,label,true,'{"Ruim":0,"Regular":0,"Bom":0,"Ótimo":0}'::jsonb from v42_seed on conflict(id) do nothing;
insert into moda_private.v42_rates select category,recycling,social from v42_seed;
create function public.moda_destination_rates() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'label',case when c.id='Moletons' then 'Moletons' else c.label end,'image',c.image,'social',r.social,'recycling',r.recycling) order by c.label),'[]')
 from moda_private.v42_rates r join public.categories c on c.id=r.category where c.active
$$;
revoke all on function public.moda_destination_rates() from public;
grant execute on function public.moda_destination_rates() to anon,authenticated;
create function moda_private.v42_score(item jsonb,location text,snapshot jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare way text:=item->>'destination'; category text:=item->>'category'; qty int:=(item->>'quantity')::int; policy moda_private.v4_point_policy;
begin
 if way is null or way not in ('social','recycling') or qty is null or qty not between 0 and 30 or (snapshot->category->>way) is null then raise exception 'Confira categoria, quantidade e destinação.'; end if;
 select * into policy from moda_private.v4_point_policy p where p.point=location;
 if qty>0 and ((way='social' and not coalesce(policy.social,true)) or (way='recycling' and not coalesce(policy.recycling,false)) or
    (policy.school is not null and not exists(select from moda_private.v4_schools s where s.id=policy.school and s.active))) then
    raise exception 'O ponto não aceita esta destinação.';
 end if;
 return item || jsonb_build_object('condition','','unit_points',(snapshot->category->>way)::int,'rule_version','destinacao-'||md5(snapshot::text));
end $$;
revoke all on function moda_private.v42_score(jsonb,text,jsonb) from public,anon,authenticated;

create or replace function moda_private.v4_dispatch(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
<<v4>>
declare a public.profiles := moda_private.actor();
  d public.donations; p public.collection_points; first_group jsonb; raw jsonb; item jsonb;
  originals jsonb; old_item jsonb; items jsonb:='[]'; count_groups int; index_no int:=0; total int:=0; points int:=0;
  maximum int; quantity int; id uuid; point_key text; operation text; state text; reason text; item_reason text;
  snapshot jsonb; approved_item jsonb; split int; partial boolean:=false; manager boolean; existing_dispute moda_private.v4_disputes; result jsonb;
begin
  if a.id is null then raise insufficient_privilege; end if;
  manager:=a.role in ('admin','superadmin');
  if op='roles' then
    return coalesce((select jsonb_agg(jsonb_build_object('point',m.point,'role',m.role)) from moda_private.v4_point_members m where m.user_id=a.id and m.active),'[]');
  elsif op='options' then
    return jsonb_build_object('categories',public.moda_destination_rates(),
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
    select jsonb_object_agg(r->>'id',r) into snapshot from jsonb_array_elements(public.moda_destination_rates()) r;
    for item in select jsonb_build_object('category',x->>'category','destination',x->>'destination',
      'quantity',sum((x->>'quantity')::int)) from jsonb_array_elements(raw) x group by x->>'category',x->>'destination'
      order by x->>'category',x->>'destination' loop
      item:=moda_private.v42_score(item,p.id,snapshot);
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
        null,
        total,p.id,nullif(args->>'campaign',''),points,args->>'image_key');
    insert into moda_private.v42_donation_rules values(id,snapshot);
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
    select s.rates into snapshot from moda_private.v42_donation_rules s where s.donation_id=d.id;
    if op='find' then return jsonb_build_object('protocol',d.protocol,'point',d.point,'status',d.status,'estimated',d.estimated,
      'items',originals,'destinationRules',snapshot,'inspection',moda_private.v4_inspection_detail(d.id),'canFinalize',d.user_id is distinct from a.id); end if;
    if d.user_id=a.id then raise insufficient_privilege using message='Você não pode fiscalizar a própria doação.'; end if;
    if d.status not in ('pending','received','reviewing') or exists(select 1 from moda_private.v4_inspections i where i.donation_id=d.id) then
      raise exception 'Esta solicitação já foi finalizada.';
    end if;
    raw:=args->'items';
    if jsonb_typeof(raw) is distinct from 'array' or jsonb_array_length(raw)<>jsonb_array_length(originals) then raise exception 'Confira todos os grupos.'; end if;
    for item in select value from jsonb_array_elements(raw) loop
      old_item:=originals->index_no;
      if snapshot is null then
        item:=moda_private.v4_group_score(item,d.point,old_item);
      else
        item:=moda_private.v42_score(item,d.point,snapshot);
      end if;
      split:=case when snapshot is not null then coalesce((item->>'split_quantity')::int,0) else 0 end;
      if split not between 0 and 30 then raise exception 'Quantidade da divisão inválida.'; end if;
      quantity:=(item->>'quantity')::int;
      item_reason:=left(btrim(coalesce(item->>'reason','')),300);
      if (item->>'category' is distinct from old_item->>'category' or item->>'condition' is distinct from old_item->>'condition' or
        item->>'destination' is distinct from old_item->>'destination' or quantity<>(old_item->>'quantity')::int or split>0)
        and length(item_reason)<3 then raise exception 'Informe o motivo de cada divergência.'; end if;
      items:=items||jsonb_build_array(item||jsonb_build_object('reason',item_reason,'origin_position',index_no));
      if split>0 then
        approved_item:=moda_private.v42_score(jsonb_build_object('category',item->>'category','quantity',split,
          'destination',case when item->>'destination'='social' then 'recycling' else 'social' end),d.point,snapshot);
        items:=items||jsonb_build_array(approved_item||jsonb_build_object('reason',item_reason,'origin_position',index_no));
        total:=total+split; points:=points+split*(approved_item->>'unit_points')::int;
      end if;
      partial:=partial or quantity+split<(old_item->>'quantity')::int;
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
        g->>'reason',(g->>'unit_points')::int,g->>'rule_version',(g->>'origin_position')::int from jsonb_array_elements(items) with ordinality s(g,n);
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
      'rates',public.moda_destination_rates(),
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
    elsif operation='destination_rate' then
      point_key:=raw->>'category';
      if nullif(btrim(raw->>'name'),'') is not null then
        point_key:=lower(btrim(point_key));
        if coalesce(point_key,'') !~ '^[a-z0-9][a-z0-9-]{1,59}$' or length(btrim(raw->>'name')) not between 2 and 100 then raise invalid_parameter_value; end if;
        insert into public.categories(id,label,active,rates) values(point_key,btrim(raw->>'name'),true,'{"Ruim":0,"Regular":0,"Bom":0,"Ótimo":0}');
      end if;
      insert into moda_private.v42_rates values(point_key,(raw->>'recycling_points')::int,(raw->>'social_points')::int)
        on conflict(category) do update set recycling=excluded.recycling,social=excluded.social;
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


create or replace function moda_private.v4_read_logistics(actor uuid, manager boolean, filters jsonb) returns jsonb
language sql stable set search_path='' as $$
  with visible_collectors as (
    select c.*,cp.name as point_name,cp.city,cp.state,pol.school,
      coalesce((select sum(i.quantity) from moda_private.v4_inspection_items i join public.donations d on d.id=i.donation_id
        where d.point=c.point and i.destination=c.destination),0) as inspected_pieces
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

