begin;

lock table public.orders in access exclusive mode;

create schema if not exists olivka_private;
revoke all on schema olivka_private from public;

create table olivka_private.order_number_counter (
  singleton boolean primary key check (singleton),
  next_number bigint not null
);

create table olivka_private.released_order_numbers (
  order_no bigint primary key
);

revoke all on olivka_private.order_number_counter, olivka_private.released_order_numbers
  from public, anon, authenticated;

do $$
declare
  number_column pg_catalog.pg_attribute%rowtype;
  number_default text;
  number_sequence regclass;
  sequence_start bigint;
  sequence_increment bigint;
  first_new_number bigint;
begin
  select * into strict number_column
  from pg_catalog.pg_attribute
  where attrelid = 'public.orders'::regclass and attname = 'order_no' and not attisdropped;

  if number_column.atttypid not in ('smallint'::regtype, 'integer'::regtype, 'bigint'::regtype) then
    raise exception 'Expected an integer column public.orders.order_no';
  end if;

  if number_column.attidentity = '' then
    select pg_catalog.pg_get_expr(adbin, adrelid) into number_default
    from pg_catalog.pg_attrdef
    where adrelid = number_column.attrelid and adnum = number_column.attnum;

    if number_default is null or number_default !~ '^nextval\(' then
      raise exception 'Review the existing order number allocator before applying this migration';
    end if;

    select dependency.refobjid::regclass into strict number_sequence
    from pg_catalog.pg_attrdef default_value
    join pg_catalog.pg_depend dependency
      on dependency.classid = 'pg_catalog.pg_attrdef'::regclass
      and dependency.objid = default_value.oid
      and dependency.refclassid = 'pg_catalog.pg_class'::regclass
    join pg_catalog.pg_sequence seq on seq.seqrelid = dependency.refobjid
    where default_value.adrelid = number_column.attrelid
      and default_value.adnum = number_column.attnum;
  else
    number_sequence := pg_catalog.pg_get_serial_sequence('public.orders', 'order_no');
  end if;

  select seqstart, seqincrement into strict sequence_start, sequence_increment
  from pg_catalog.pg_sequence
  where seqrelid = number_sequence;

  if sequence_increment <> 1 then
    raise exception 'Expected the existing order sequence to increment by one';
  end if;

  -- Continue the sequence without recycling gaps from before the migration.
  select greatest(
    max(order_no)::bigint + 1,
    coalesce(pg_catalog.pg_sequence_last_value(number_sequence) + 1, sequence_start)
  )
  into first_new_number
  from public.orders;

  insert into olivka_private.order_number_counter (singleton, next_number)
  values (true, first_new_number);

  if not exists (
    select 1
    from pg_catalog.pg_index
    where indrelid = number_column.attrelid and indisunique and indisvalid and indimmediate
      and indpred is null and indnkeyatts = 1 and indkey[0] = number_column.attnum
  ) then
    create unique index orders_order_no_unique on public.orders (order_no);
  end if;
end;
$$;

alter table public.orders alter column order_no drop identity if exists;
alter table public.orders alter column order_no drop default;

create function olivka_private.is_order_owner()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid() and role = 'owner'
  );
$$;

revoke all on function olivka_private.is_order_owner() from public;
grant usage on schema olivka_private to anon, authenticated, service_role;
grant execute on function olivka_private.is_order_owner() to anon, authenticated, service_role;

alter table public.orders enable row level security;
grant delete on public.orders to authenticated;
revoke truncate on public.orders from public, anon, authenticated;

create policy olivka_order_delete_owner_required
  on public.orders as restrictive for delete to public
  using ((select olivka_private.is_order_owner()));

create policy olivka_order_delete_owner_allowed
  on public.orders for delete to authenticated
  using ((select olivka_private.is_order_owner()));

create function olivka_private.assign_order_number()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  allocated_number bigint;
  next_unused bigint;
begin
  -- Serialize allocation until the order is committed or rolled back.
  select next_number into strict next_unused
  from olivka_private.order_number_counter
  where singleton
  for update;

  delete from olivka_private.released_order_numbers
  where order_no = (select min(order_no) from olivka_private.released_order_numbers)
  returning order_no into allocated_number;

  if not found then
    allocated_number := next_unused;
    update olivka_private.order_number_counter
    set next_number = next_unused + 1
    where singleton;
  end if;

  new.order_no := allocated_number;
  return new;
end;
$$;

create function olivka_private.release_order_number()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- A foreign-key cascade can bypass the order's RLS policy.
  if (pg_catalog.current_setting('role', true) in ('anon', 'authenticated') or auth.uid() is not null)
     and not olivka_private.is_order_owner() then
    raise exception 'Удалять заказы может только владелец' using errcode = '42501';
  end if;

  if old.order_no is not null then
    insert into olivka_private.released_order_numbers (order_no)
    values (old.order_no);
  end if;
  return old;
end;
$$;

create function olivka_private.reject_order_renumbering()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Номер существующего заказа изменить нельзя' using errcode = '23514';
end;
$$;

create trigger olivka_assign_order_number
before insert on public.orders
for each row execute function olivka_private.assign_order_number();

create trigger olivka_release_order_number
after delete on public.orders
for each row execute function olivka_private.release_order_number();

create trigger olivka_reject_order_renumbering
after update on public.orders
for each row when (old.order_no is distinct from new.order_no)
execute function olivka_private.reject_order_renumbering();

revoke all on function olivka_private.assign_order_number(),
  olivka_private.release_order_number(), olivka_private.reject_order_renumbering()
  from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
