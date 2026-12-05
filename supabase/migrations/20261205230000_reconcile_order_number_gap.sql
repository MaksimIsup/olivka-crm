begin;

-- Keep the number allocator and order writes out of the correction until commit.
lock table public.orders in access exclusive mode;

do $$
declare
  next_unused bigint;
  test_buyer text;
  target_occupied boolean;
  newly_released text;
begin
  select next_number into strict next_unused
  from olivka_private.order_number_counter
  where singleton
  for update;

  if exists (select 1 from public.orders where order_no >= next_unused) then
    raise exception 'The order number counter is behind an existing order; review it before correcting the gap';
  end if;

  select buyer_name into test_buyer from public.orders where order_no = 1193;
  if found then
    target_occupied := exists (select 1 from public.orders where order_no = 1191);

    -- Normalize Cyrillic case independently of the database locale.
    if translate(regexp_replace(test_buyer, '[[:space:]]', '', 'g'),
                 'ТЕС' || chr(160) || chr(8239), 'тес') is distinct from 'тест' then
      raise notice 'Order 1193 does not match the test order; its number was kept';
    elsif target_occupied then
      raise notice 'Order number 1191 is already in use; the test order 1193 was kept';
    else
      -- Disable only the renumbering guard inside the locked transaction.
      alter table public.orders disable trigger olivka_reject_order_renumbering;
      update public.orders set order_no = 1191 where order_no = 1193;
      alter table public.orders enable trigger olivka_reject_order_renumbering;
      raise notice 'Moved test order 1193 to 1191';
    end if;
  end if;

  -- The corrected order may now occupy a number already in the reuse queue.
  delete from olivka_private.released_order_numbers released
  where released.order_no in (1191, 1192, 1193)
    and exists (select 1 from public.orders active where active.order_no = released.order_no);

  with added as (
    insert into olivka_private.released_order_numbers (order_no)
    select candidate.order_no
    from (values (1191), (1192), (1193)) candidate(order_no)
    where candidate.order_no < next_unused
      and not exists (select 1 from public.orders active where active.order_no = candidate.order_no)
      and (candidate.order_no <> 1191
           or not exists (select 1 from public.orders active where active.order_no = 1193))
    on conflict (order_no) do nothing
    returning order_no
  )
  select string_agg(order_no::text, ', ' order by order_no) into newly_released from added;

  if newly_released is not null then
    raise notice 'Released order numbers: %', newly_released;
  end if;
end;
$$;

commit;

-- The SQL Editor shows the affected number range without any order details.
select order_no as "Номер заказа"
from public.orders
where order_no between 1190 and 1193
order by order_no;
