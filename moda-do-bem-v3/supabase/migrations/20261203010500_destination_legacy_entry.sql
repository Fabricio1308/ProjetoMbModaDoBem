-- Route older clients through the same scoring and QR workflow.
do $$
declare src text:=pg_get_functiondef('moda_private.moda_write(text,jsonb)'::regprocedure); a int; b int;
begin
 a:=strpos(src,$s$when 'donate' then$s$);
 b:=strpos(src,$s$when 'transition' then$s$);
 if a=0 or b<=a then raise exception 'Legacy donation entry point changed'; end if;
 execute left(src,a-1)||$s$when 'donate' then
   return moda_private.v4_dispatch('create',args||jsonb_build_object('items',jsonb_build_array(
     jsonb_build_object('category',args->>'category','destination','social','quantity',args->>'quantity'))));
 $s$||substr(src,b);
end $$;

create function moda_private.v42_report_pieces(ref uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_object_agg(q.destination,q.pieces) from (
  select i.destination,sum(i.quantity) pieces from (
   select destination,quantity from moda_private.v4_inspection_items where donation_id=ref
   union all select destination,quantity from moda_private.v4_donation_items where donation_id=ref
    and not exists(select from moda_private.v4_inspections where donation_id=ref)
  ) i group by i.destination
 ) q
$$;
revoke all on function moda_private.v42_report_pieces(uuid) from public,anon,authenticated;
do $$
declare src text:=pg_get_functiondef('moda_private.moda_read(text,jsonb)'::regprocedure); changed text;
begin
 changed:=replace(src,$s$select r.*,p.name as donor from public.donations r$s$,
   $s$select r.*,p.name as donor,moda_private.v42_report_pieces(r.id) as destination_pieces from public.donations r$s$);
 if changed=src then raise exception 'Donation reporting query changed'; end if;
 execute changed;
end $$;
