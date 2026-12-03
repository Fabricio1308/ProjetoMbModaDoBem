create table moda_private.v41_demo_merchants (
  merchant text primary key references moda_private.v4_merchants(id),
  donor uuid references public.profiles(id) on delete set null
);
create table moda_private.v41_demo_usage (
  voucher text primary key references moda_private.v4_vouchers(id),
  merchant text not null references moda_private.v41_demo_merchants(merchant),
  store text not null references moda_private.v4_stores(id),
  cents int not null check(cents=200),
  created_at text not null,
  business_on text not null
);
alter table moda_private.v41_demo_merchants enable row level security;
alter table moda_private.v41_demo_usage enable row level security;
revoke all on moda_private.v41_demo_merchants,moda_private.v41_demo_usage from public,anon,authenticated;

create function moda_private.record_demo_usage() returns trigger
language plpgsql set search_path='' as $$
begin
 if not exists(select from moda_private.v41_demo_merchants m where m.merchant=new.merchant) then return new; end if;
 if new.kind<>'usage' then raise exception 'Lançamento demonstrativo inválido.'; end if;
 insert into moda_private.v41_demo_usage values(new.voucher,new.merchant,new.store,new.cents,new.created_at,new.business_on);
 return null;
end $$;
revoke all on function moda_private.record_demo_usage() from public,anon,authenticated;
create trigger record_demo_usage before insert on moda_private.v4_charges
for each row execute function moda_private.record_demo_usage();

do $$
declare
 original text:=pg_get_functiondef('public.moda_v4_commerce(text,jsonb)'::regprocedure);
 updated text:=original;
 needle text;
begin
 needle:=$s$and exists(select from moda_private.accepted_offer_fee(m.id,s.id,o.id,today))$s$;
 if position(needle in updated)=0 then raise exception 'Marketplace definition changed'; end if;
 updated:=replace(updated,needle,needle||' and not exists(select from v41_demo_merchants dm where dm.merchant=m.id and dm.donor is distinct from u)');
 needle:=$s$where r.id=args->>'version' and r.status='approved'$s$;
 if position(needle in updated)=0 then raise exception 'Redemption definition changed'; end if;
 updated:=replace(updated,needle,needle||' and not exists(select from v41_demo_merchants dm where dm.merchant=m.id and dm.donor is distinct from u)');
 needle:=$s$select c.*,a.label,s.name location from v4_charges c join v4_merchants m on m.id=c.merchant left join v4_vouchers a on a.id=c.voucher left join v4_stores s on s.id=c.store where fin or m.owner=u order by c.created_at desc limit 300$s$;
 if position(needle in updated)=0 then raise exception 'Finance definition changed'; end if;
 updated:=replace(updated,needle,$s$select * from (
   select c.*,a.label,s.name location,false demonstration
   from v4_charges c join v4_merchants m on m.id=c.merchant left join v4_vouchers a on a.id=c.voucher left join v4_stores s on s.id=c.store where fin or m.owner=u
   union all
   select d.voucher,d.voucher,d.merchant,d.store,d.cents,'usage',null,null,'Demonstração sem cobrança',d.created_at,d.business_on,
     a.label,s.name,true
   from v41_demo_usage d join v4_merchants m on m.id=d.merchant join v4_vouchers a on a.id=d.voucher join v4_stores s on s.id=d.store
   where m.owner=u
 ) entries order by created_at desc limit 300$s$);
 execute updated;
end $$;
