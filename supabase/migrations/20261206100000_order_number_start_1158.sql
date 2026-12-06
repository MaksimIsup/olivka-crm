begin;

lock table public.orders in access exclusive mode;

-- Existing numbering migration must already be installed.
-- Keep all existing orders unchanged and never allocate numbers below 1158.
create or replace function olivka_private.assign_order_number()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  candidate bigint;
  released bigint;
  allocated bigint;
begin
  select greatest(next_number,1158) into strict candidate
  from olivka_private.order_number_counter
  where singleton
  for update;

  while exists (select 1 from public.orders where order_no=candidate) loop
    candidate := candidate + 1;
  end loop;

  select min(r.order_no) into released
  from olivka_private.released_order_numbers r
  where r.order_no>=1158
    and not exists (select 1 from public.orders o where o.order_no=r.order_no);

  allocated := least(candidate,coalesce(released,candidate));

  delete from olivka_private.released_order_numbers
  where order_no=allocated;

  update olivka_private.order_number_counter
  set next_number=case when allocated=candidate then candidate+1 else candidate end
  where singleton;

  new.order_no := allocated;
  return new;
end;
$$;

delete from olivka_private.released_order_numbers r
where r.order_no<1158
   or exists (select 1 from public.orders o where o.order_no=r.order_no);

update olivka_private.order_number_counter
set next_number=1158
where singleton;

-- Verify the actual allocator trigger and singleton are present.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid='public.orders'::regclass
      and tgname='olivka_assign_order_number'
      and tgenabled in ('O','A')
      and tgfoid='olivka_private.assign_order_number()'::regprocedure
  ) or not exists (
    select 1 from olivka_private.order_number_counter where singleton
  ) then
    raise exception 'Order numbering migration is not active; no changes were applied';
  end if;
end;
$$;

commit;

-- Read-only verification: show the next available number without reserving it.
with recursive next_free(n) as (
  select 1158::bigint
  union all
  select n+1 from next_free
  where exists (select 1 from public.orders where order_no=n)
)
select max(n) as "Следующий номер заказа" from next_free;
