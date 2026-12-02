-- Issue a legacy voucher as part of the existing atomic redemption transaction.
-- Existing redemptions and previously assigned codes are preserved.
create function moda_private.issue_legacy_voucher() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.voucher is null then
   new.voucher:='VCH-'||upper(left(replace(gen_random_uuid()::text,'-',''),10)||left(replace(gen_random_uuid()::text,'-',''),10));
   select r.expires_at into new.expires_at from public.rewards r where r.id=new.reward_id;
 end if;
 return new;
end $$;
revoke all on function moda_private.issue_legacy_voucher() from public,anon,authenticated;
create trigger issue_legacy_voucher before insert on public.reward_redemptions
for each row execute function moda_private.issue_legacy_voucher();

create function public.moda_legacy_wallet(redemption uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.profiles:=moda_private.actor();
 day_key date:=(now() at time zone 'America/Sao_Paulo')::date;
 result jsonb;
begin
 if redemption is not null then
   select jsonb_build_object('code',x.voucher) into result from public.reward_redemptions x
   where x.id=redemption and x.user_id=a.id and x.used_at is null
   and (x.expires_at is null or x.expires_at>=day_key) and x.voucher~'^VCH-[A-F0-9]{20}$';
   if not found then raise no_data_found using message='Voucher indisponível.'; end if;
   return result;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.redeemed_at desc) from (
   select d.id,d.label,d.cost points,p.name location,r.description conditions,d.expires_at expires_on,
    d.used_at,d.created_at redeemed_at,true legacy,
    case when d.used_at is not null then 'used' when d.voucher is null then 'pending' when d.expires_at<day_key then 'expired' else 'active' end status,
    case when d.used_at is null and (d.expires_at is null or d.expires_at>=day_key) then d.voucher end code
   from public.reward_redemptions d join public.rewards r on r.id=d.reward_id
   left join public.partners p on p.id=r.partner_id where d.user_id=a.id order by d.created_at desc,d.id limit 100
 ) x),'[]'::jsonb);
end $$;
revoke all on function public.moda_legacy_wallet(uuid) from public,anon,authenticated;
grant execute on function public.moda_legacy_wallet(uuid) to authenticated;

-- Update the message without changing the versioned legacy transaction logic.
do $$
declare original text:=pg_get_functiondef('moda_private.moda_write(text,jsonb)'::regprocedure);
 revised text;
begin
 revised:=replace(original,
   $old$'Resgate solicitado','Acompanhe a emissão do voucher no seu histórico.','/conta#resgates'$old$,
   $new$'Voucher disponível','Consulte o código na carteira.','/carteira'$new$);
 if revised=original then raise exception 'Unexpected legacy redemption notification'; end if;
 execute revised;
end $$;
