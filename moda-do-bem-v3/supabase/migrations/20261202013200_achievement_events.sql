create function moda_private.achievement_events() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p public.profiles:=moda_private.actor();
begin
  return coalesce((
    select jsonb_agg(event order by event->>'date')
    from (
      select jsonb_build_object('kind','donation','date',coalesce(h.approved_at,d.created_at),
        'pieces',d.quantity,'campaign',d.campaign) as event
      from public.donations d
      left join lateral (
        select min(dh.created_at) as approved_at from public.donation_history dh
        where dh.donation_id=d.id and dh.status='approved'
      ) h on true
      where d.user_id=p.id and d.status='approved'
      union all
      select jsonb_build_object('kind','redemption','date',r.created_at)
      from public.reward_redemptions r where r.user_id=p.id
    ) events
  ),'[]'::jsonb);
end $$;
revoke execute on function moda_private.achievement_events() from public, anon;
grant execute on function moda_private.achievement_events() to authenticated;

create function public.moda_achievement_events() returns jsonb
language sql stable security invoker set search_path='' as $$
  select moda_private.achievement_events();
$$;
revoke execute on function public.moda_achievement_events() from public, anon;
grant execute on function public.moda_achievement_events() to authenticated;
