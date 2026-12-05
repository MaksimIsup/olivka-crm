begin;

alter table public.orders drop constraint orders_included_design_has_no_extra_charge;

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

  -- The design rate pays for the work in either pricing mode.
  if new.design_qty > 0 and new.design_price_per_unit is null then
    if tariff_design is null then
      raise exception 'У товара не задана цена дизайна' using errcode = '23514';
    end if;
    new.design_price_per_unit := tariff_design;
  end if;
  return new;
end;
$$;

-- Earlier included orders received a zero rate even when no design was selected.
-- Leave rates on orders with design in place for the owner to review.
update public.orders
set design_price_per_unit = null
where design_included is true and design_qty = 0 and design_price_per_unit = 0;

notify pgrst, 'reload schema';

commit;
