
create or replace function moda_private.actor() returns public.profiles
language plpgsql stable security definer set search_path='' as $$
declare p public.profiles;
begin
  if auth.uid() is null or not exists(
    select 1 from auth.sessions s join auth.users u on u.id=s.user_id
    where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()
    and u.email_confirmed_at is not null and (s.not_after is null or s.not_after>now())
  ) then raise exception 'Sessão inválida ou e-mail não confirmado.' using errcode='42501'; end if;
  select * into p from public.profiles where id=auth.uid();
  if not found then raise exception 'Perfil indisponível.' using errcode='42501'; end if;
  return p;
end $$;

create table moda_private.user_onboarding (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  completed_at timestamptz not null default now()
);
alter table moda_private.user_onboarding enable row level security;

create function moda_private.onboarding(finish boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare p public.profiles:=moda_private.actor();
begin
  if finish then
    insert into moda_private.user_onboarding(user_id) values(p.id) on conflict do nothing;
  end if;
  return exists(select 1 from moda_private.user_onboarding where user_id=p.id);
end $$;
revoke execute on function moda_private.onboarding(boolean) from public, anon;
grant execute on function moda_private.onboarding(boolean) to authenticated;

create function public.moda_onboarding(finish boolean default false) returns boolean
language sql security invoker set search_path='' as $$
  select moda_private.onboarding(finish);
$$;
revoke execute on function public.moda_onboarding(boolean) from public, anon;
grant execute on function public.moda_onboarding(boolean) to authenticated;
