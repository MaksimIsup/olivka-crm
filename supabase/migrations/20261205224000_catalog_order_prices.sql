begin;

alter table public.products
  add column sale_price numeric,
  add column design_price numeric,
  add constraint products_sale_price_valid check (
    sale_price > 0 and sale_price < 'Infinity'::numeric and sale_price = round(sale_price, 2)
  ),
  add constraint products_design_price_valid check (
    design_price >= 0 and design_price < 'Infinity'::numeric and design_price = round(design_price, 2)
  );

alter table public.orders
  add column design_qty integer not null default 0,
  add column design_price_per_unit numeric,
  add constraint orders_design_qty_nonnegative check (design_qty >= 0),
  add constraint orders_design_price_valid check (
    design_price_per_unit >= 0
    and design_price_per_unit < 'Infinity'::numeric
    and design_price_per_unit = round(design_price_per_unit, 2)
  ),
  add constraint orders_design_qty_has_price check (design_qty = 0 or design_price_per_unit is not null);

do $$
declare
  view_definition text;
  view_options text;
  invoker_view boolean;
  require_check_option boolean;
  grantee name;
begin
  select pg_catalog.pg_get_viewdef(views.oid),
    string_agg(format('%I = %L', options.option_name, options.option_value), ', ')
      filter (where options.option_name is not null),
    coalesce(bool_or(case when options.option_name = 'security_invoker' then options.option_value::boolean end), false),
    coalesce(bool_or(options.option_name = 'check_option'), false)
  into view_definition, view_options, invoker_view, require_check_option
  from pg_catalog.pg_class views
  left join lateral pg_catalog.pg_options_to_table(views.reloptions) options on true
  where views.oid = 'public.product_list'::regclass and views.relkind = 'v'
  group by views.oid;

  if view_definition is null or require_check_option then
    raise exception 'Review the existing public.product_list view before applying this migration';
  end if;

  -- Keep the existing view's filters, visible columns, ownership and privileges.
  execute format(
    'create or replace view public.product_list %s as
       select listed.*, product.sale_price, product.design_price
       from (%s) listed
       join public.products product on product.id = listed.id',
    case when view_options is not null then 'with (' || view_options || ')' else '' end,
    regexp_replace(view_definition, ';[[:space:]]*$', '')
  );

  for grantee in
    select rolname from pg_catalog.pg_roles where rolname in ('anon', 'authenticated', 'service_role')
  loop
    if pg_catalog.has_column_privilege(grantee, 'public.product_list', 'id', 'SELECT') then
      execute format('grant select (sale_price, design_price) on public.product_list to %I', grantee);
      if invoker_view and pg_catalog.has_column_privilege(grantee, 'public.products', 'id', 'SELECT') then
        execute format('grant select (sale_price, design_price) on public.products to %I', grantee);
      end if;
    end if;
  end loop;
end;
$$;

create schema if not exists olivka_private;
revoke all on schema olivka_private from public;

create function olivka_private.can_set_catalog_prices()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null and pg_catalog.current_setting('role', true) not in ('anon', 'authenticated')
      then true
    else exists (
      select 1 from public.profiles
      where user_id = auth.uid() and role = 'owner'
    )
  end;
$$;

create function olivka_private.guard_catalog_prices()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  changed boolean;
begin
  changed := case when tg_op = 'INSERT'
    then new.sale_price is not null or new.design_price is not null
    else new.sale_price is distinct from old.sale_price or new.design_price is distinct from old.design_price
  end;

  if changed and not olivka_private.can_set_catalog_prices() then
    raise exception 'Цены в каталоге может менять только владелец' using errcode = '42501';
  end if;
  return new;
end;
$$;

create function olivka_private.apply_order_prices()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  catalog_name public.products.name%type;
  tariff_sale numeric;
  tariff_design numeric;
begin
  if tg_op = 'INSERT' then
    select product.name, product.sale_price, product.design_price
    into catalog_name, tariff_sale, tariff_design
    from public.products product
    where product.id = new.product_id and product.active;

    if tariff_sale is null then
      raise exception 'У товара не задана цена продажи или он недоступен' using errcode = '23514';
    end if;

    new.product_name := catalog_name;
    new.price_per_unit := tariff_sale;
    new.design_price_per_unit := null;
  else
    if (new.product_id is distinct from old.product_id or new.product_name is distinct from old.product_name)
       and not olivka_private.can_set_catalog_prices() then
      raise exception 'Товар в существующем заказе может менять только владелец' using errcode = '42501';
    end if;

    if (new.price_per_unit is distinct from old.price_per_unit
        or new.design_price_per_unit is distinct from old.design_price_per_unit)
       and not olivka_private.can_set_catalog_prices() then
      raise exception 'Цены в заказе может менять только владелец' using errcode = '42501';
    end if;

    if new.design_qty > 0 and new.design_price_per_unit is null then
      select design_price into tariff_design from public.products where id = new.product_id;
    end if;
  end if;

  if new.design_qty > 0 and new.design_price_per_unit is null then
    if tariff_design is null then
      raise exception 'У товара не задана цена дизайна' using errcode = '23514';
    end if;
    new.design_price_per_unit := tariff_design;
  end if;
  return new;
end;
$$;

create trigger olivka_guard_catalog_prices
before insert or update on public.products
for each row execute function olivka_private.guard_catalog_prices();

create trigger olivka_apply_order_prices
before insert or update on public.orders
for each row execute function olivka_private.apply_order_prices();

revoke all on function olivka_private.can_set_catalog_prices(),
  olivka_private.guard_catalog_prices(), olivka_private.apply_order_prices()
  from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
