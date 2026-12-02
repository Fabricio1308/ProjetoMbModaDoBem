create schema moda_private;
revoke all on schema moda_private from public;
grant usage on schema moda_private to anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  role text not null default 'donor' check (role in ('donor','operator','admin','superadmin')),
  points integer not null default 0 check (points >= 0),
  preferences boolean not null default true,
  terms_at timestamptz not null default now(),
  avatar_key text,
  created_at timestamptz not null default now()
);
create table public.categories (
  id text primary key, label text not null check (char_length(label) between 2 and 100),
  image text, active boolean not null, rates jsonb not null,
  check (jsonb_typeof(rates)='object' and rates ?& array['Ruim','Regular','Bom','Ótimo']
    and (rates->>'Ruim')::integer between 0 and 1000000 and (rates->>'Regular')::integer between 0 and 1000000
    and (rates->>'Bom')::integer between 0 and 1000000 and (rates->>'Ótimo')::integer between 0 and 1000000)
);
create table public.collection_points (
  id text primary key, name text not null check (char_length(name) between 2 and 100), address text, city text not null,
  state text not null check(state ~ '^[A-Z]{2}$'), cep text check(cep ~ '^[0-9]{5}-?[0-9]{3}$'),
  hours text, contact text, instructions text, active boolean not null
);
create table public.partners (
  id text primary key, name text not null check (char_length(name) between 2 and 100),
  description text, website text check(website ~ '^https://'), active boolean not null
);
create table public.campaigns (
  id text primary key, name text not null check (char_length(name) between 2 and 100), description text not null,
  target integer not null check (target between 1 and 1000000), starts_at date not null, ends_at date not null check (ends_at >= starts_at),
  point_id text references public.collection_points(id), priority_category text references public.categories(id),
  active boolean not null
);
create table public.rewards (
  id text primary key, name text not null check (char_length(name) between 2 and 100), description text,
  amount integer not null check(amount between 0 and 1000000), cost integer not null check (cost between 1 and 1000000),
  stock integer not null check (stock between 0 and 1000000), active boolean not null, expires_at date,
  partner_id text references public.partners(id), check(not active or partner_id is not null)
);
create table public.donations (
  id uuid primary key, user_id uuid references public.profiles(id) on delete set null,
  protocol text not null unique default ('MDB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  category text not null references public.categories(id), condition text not null check (condition in ('Ruim','Regular','Bom','Ótimo')),
  quantity integer not null check (quantity between 1 and 30), point text not null references public.collection_points(id),
  campaign text references public.campaigns(id), status text not null default 'pending' check (status in ('pending','received','reviewing','approved','rejected','cancelled')),
  estimated integer not null check (estimated >= 0), awarded integer not null default 0 check (awarded >= 0),
  image_key text, reason text check(char_length(reason)<=300), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index donations_by_owner on public.donations(user_id, created_at desc);
create index donations_by_status on public.donations(status, created_at desc);
create index donations_by_campaign on public.donations(campaign, status);
create table public.donation_history (
  id bigint generated always as identity primary key, donation_id uuid not null references public.donations(id),
  actor uuid references public.profiles(id) on delete set null, status text not null,
  note text check(char_length(note)<=300), created_at timestamptz not null default now()
);
create index donation_history_lookup on public.donation_history(donation_id,id);
create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id) on delete set null,
  reward_id text not null references public.rewards(id), request_id uuid not null, label text not null,
  cost integer not null check(cost>0), protocol text not null unique default ('RES-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))),
  voucher text unique check(char_length(voucher) between 1 and 100), expires_at date,
  used_at timestamptz, created_at timestamptz not null default now(), unique(user_id,request_id)
);
create index redemption_by_owner on public.reward_redemptions(user_id,created_at desc);
create table public.points_ledger (
  id bigint generated always as identity primary key, user_id uuid references public.profiles(id) on delete set null,
  amount integer not null, source text not null check(source in ('donation','redemption','migration')),
  source_id uuid not null, created_at timestamptz not null default now(), unique(source,source_id)
);
create index points_by_owner on public.points_ledger(user_id,id desc);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null, body text not null, link text not null, read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_by_owner on public.notifications(user_id,created_at desc);
create table public.audit_log (
  id bigint generated always as identity primary key, actor uuid references public.profiles(id) on delete set null,
  action text not null, entity text not null, entity_id text not null, previous jsonb, change jsonb, created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['profiles','categories','collection_points','partners','campaigns','rewards','donations',
    'donation_history','reward_redemptions','points_ledger','notifications','audit_log']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
end $$;
create policy own_profile on public.profiles for select to authenticated using ((select auth.uid())=id);
create policy own_donations on public.donations for select to authenticated using ((select auth.uid())=user_id);
create policy own_redemptions on public.reward_redemptions for select to authenticated using ((select auth.uid())=user_id);
create policy own_ledger on public.points_ledger for select to authenticated using ((select auth.uid())=user_id);
create policy own_notifications on public.notifications for select to authenticated using ((select auth.uid())=user_id);

create function moda_private.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
declare display_name text;
begin
  display_name := left(btrim(coalesce(new.raw_user_meta_data->>'display_name','')),100);
  if char_length(display_name)<2 then display_name := 'Doador'; end if;
  insert into public.profiles(id,name) values(new.id,display_name);
  return new;
end $$;
revoke all on function moda_private.create_profile() from public;
create trigger moda_create_profile after insert on auth.users
for each row execute function moda_private.create_profile();

insert into public.categories(id,label,image,active,rates) values
('Camisetas','Camisetas e regatas','camiseta-doar.svg',true,'{"Ruim":10,"Regular":15,"Bom":20,"Ótimo":30}'),
('Calças','Calças','calca-doar.svg',true,'{"Ruim":5,"Regular":10,"Bom":15,"Ótimo":25}'),
('Moletons','Jaquetas e moletons','moletom-doar.svg',true,'{"Ruim":20,"Regular":30,"Bom":45,"Ótimo":60}'),
('Vestidos','Vestidos','vestido-doar.svg',true,'{"Ruim":15,"Regular":25,"Bom":30,"Ótimo":40}');
insert into public.collection_points(id,name,city,state,instructions,active) values
('etec-antonio-furlan','Etec Antônio Furlan','Barueri','SP','Local utilizado na edição original do projeto. Disponibilidade atual ainda não confirmada.',false);
insert into public.rewards(id,name,description,amount,cost,stock,active) values
('vale-50','Vale-presente de R$ 50','Emissão depende de disponibilidade e autorização.',50,500,0,false),
('vale-100','Vale-presente de R$ 100','Emissão depende de disponibilidade e autorização.',100,900,0,false);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('moda-private','moda-private',false,1048576,array['image/png','image/jpeg']);
create function moda_private.can_read_image(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists(
    select 1 from public.profiles p where p.id=auth.uid()
    and (split_part(object_name,'/',1)=p.id::text or (p.role in ('operator','admin','superadmin')
      and exists(select 1 from public.donations d where d.image_key=object_name)))
  )
$$;
revoke all on function moda_private.can_read_image(text) from public;
grant execute on function moda_private.can_read_image(text) to authenticated;
create policy moda_read_private on storage.objects for select to authenticated
using (bucket_id='moda-private' and moda_private.can_read_image(name));
create policy moda_insert_private on storage.objects for insert to authenticated
with check(bucket_id='moda-private' and split_part(name,'/',1)=auth.uid()::text
  and name ~ '^[0-9a-f-]{36}/(avatar|donations/[0-9a-f-]{36})$');
create policy moda_update_avatar on storage.objects for update to authenticated
using(bucket_id='moda-private' and name=auth.uid()::text||'/avatar')
with check(bucket_id='moda-private' and name=auth.uid()::text||'/avatar');
create policy moda_remove_private on storage.objects for delete to authenticated
using(bucket_id='moda-private' and split_part(name,'/',1)=auth.uid()::text);

