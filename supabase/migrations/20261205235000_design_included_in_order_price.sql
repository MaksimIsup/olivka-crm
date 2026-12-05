begin;

alter table public.products add column design_included boolean not null default false;

alter table public.orders
  add column design_included boolean,
  add constraint orders_included_design_has_no_extra_charge check (
    design_included is not true or design_price_per_unit is not distinct from 0
  );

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

  execute format(
    'create or replace view public.product_list %s as
       select listed.*, product.design_included
       from (%s) listed
       join public.products product on product.id = listed.id',
    case when view_options is not null then 'with (' || view_options || ')' else '' end,
    regexp_replace(view_definition, ';[[:space:]]*$', '')
  );

  for grantee in
    select rolname from pg_catalog.pg_roles where rolname in ('anon', 'authenticated', 'service_role')
  loop
    if pg_catalog.has_column_privilege(grantee, 'public.product_list', 'id', 'SELECT') then
      execute format('grant select (design_included) on public.product_list to %I', grantee);
      if invoker_view and pg_catalog.has_column_privilege(grantee, 'public.products', 'id', 'SELECT') then
        execute format('grant select (design_included) on public.products to %I', grantee);
      end if;
    end if;
  end loop;
end;
$$;

create or replace function olivka_private.guard_catalog_prices()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  changed boolean;
begin
  changed := case when tg_op = 'INSERT'
    then new.sale_price is not null or new.design_price is not null or new.design_included
    else new.sale_price is distinct from old.sale_price
      or new.design_price is distinct from old.design_price
      or new.design_included is distinct from old.design_included
  end;

  if changed and not olivka_private.can_set_catalog_prices() then
    raise exception 'Условия продажи может менять только владелец' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function olivka_private.apply_order_prices()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  catalog_name public.products.name%type;
  tariff_sale numeric;
  tariff_design numeric;
  catalog_design_included boolean;
begin
  if tg_op = 'INSERT' then
    select product.name, product.sale_price, product.design_price, product.design_included
    into catalog_name, tariff_sale, tariff_design, catalog_design_included
    from public.products product
    where product.id = new.product_id and product.active;

    if tariff_sale is null then
      raise exception 'У товара не задана цена продажи или он недоступен' using errcode = '23514';
    end if;

    new.product_name := catalog_name;
    new.price_per_unit := tariff_sale;
    new.design_included := catalog_design_included;
    new.design_price_per_unit := null;
  else
    if (new.product_id is distinct from old.product_id or new.product_name is distinct from old.product_name)
       and not olivka_private.can_set_catalog_prices() then
      raise exception 'Товар в существующем заказе может менять только владелец' using errcode = '42501';
    end if;

    if new.design_included is distinct from old.design_included then
      raise exception 'Условия оплаты дизайна зафиксированы в заказе' using errcode = '23514';
    end if;

    if (new.price_per_unit is distinct from old.price_per_unit
        or new.design_price_per_unit is distinct from old.design_price_per_unit)
       and not olivka_private.can_set_catalog_prices() then
      raise exception 'Цены в заказе может менять только владелец' using errcode = '42501';
    end if;

    if new.design_qty > 0 and (new.design_included is null or new.design_price_per_unit is null) then
      select product.design_price, product.design_included
      into tariff_design, catalog_design_included
      from public.products product
      where product.id = new.product_id;

      if new.design_included is null then
        -- An existing design rate, even a zero rate, predates included design.
        new.design_included := old.design_price_per_unit is null and coalesce(catalog_design_included, false);
      end if;
    end if;
  end if;

  if new.design_included then
    if new.design_price_per_unit <> 0 then
      raise exception 'Дизайн уже включён в стоимость заказа' using errcode = '23514';
    end if;
    new.design_price_per_unit := 0;
  elsif new.design_qty > 0 and new.design_price_per_unit is null then
    if tariff_design is null then
      raise exception 'У товара не задана цена дизайна' using errcode = '23514';
    end if;
    new.design_price_per_unit := tariff_design;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';

commit;
