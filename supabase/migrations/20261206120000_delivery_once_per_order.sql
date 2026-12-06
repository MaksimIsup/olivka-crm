-- Delivery is a single expense per order, not per unit or per line.
-- Requires the multi-order-items migration (20261206110000).
-- Does not rewrite previously saved reports.
begin;

create or replace function olivka_private.payroll_report_totals()
returns trigger language plpgsql security definer set search_path=''
as $$
declare p date; start_value date; actual_fee numeric;
  a numeric;c numeric;ad numeric;
begin
  p:=olivka_private.payroll_period(new.period::text);
  select start_period into start_value from olivka_private.payroll_config where singleton;
  if p is null or p<start_value then return new; end if;
  select coalesce(sum(amount),0) into actual_fee from olivka_private.payroll_entries where period=p and kind in ('order','design');
  -- Rebuild totals for the report period; repeat execution is idempotent.
    with lines as (
      select o.id as order_id,o.product_id,coalesce(o.qty,0)::numeric qty,coalesce(o.price_per_unit,0) price,
        coalesce(o.design_qty,0)::numeric designs,coalesce(o.design_price_per_unit,0) design_price,coalesce(o.design_included,false) included
      from public.orders o where o.stage is distinct from 'cancelled'
        and date_trunc('month',o.created_at::timestamptz at time zone 'Europe/Moscow')::date=p
      union all
      select o.id,(j->>'product_id')::uuid,(j->>'qty')::numeric,(j->>'price_per_unit')::numeric,
        (j->>'design_qty')::numeric,coalesce((j->>'design_price_per_unit')::numeric,0),(j->>'design_included')::boolean
      from public.orders o cross join lateral jsonb_array_elements(o.extra_items) j
      where o.stage is distinct from 'cancelled' and date_trunc('month',o.created_at::timestamptz at time zone 'Europe/Moscow')::date=p
    ), vals as (
      select l.order_id,l.qty*l.price+case when l.included then 0 else l.designs*l.design_price end as amount,
        l.qty*coalesce(pr.unit_cost,0)+
        coalesce((select sum(pc.amount*case when pc.per_unit then l.qty else 1 end) from public.product_costs pc where pc.product_id=l.product_id),0) as cost,
        coalesce(pr.ad_percent,0) as ad_percent,
        case when l.qty>0 then greatest(coalesce(pr.delivery_cost,0),0) else 0 end as delivery
      from lines l left join public.products pr on pr.id=l.product_id
    ), per_order as (
      select order_id,sum(amount) amount,sum(cost)+max(delivery) cost,sum(amount*ad_percent/100) ad
      from vals group by order_id
    ) select coalesce(sum(amount),0),coalesce(sum(cost),0),coalesce(sum(ad),0) into a,c,ad from per_order;
    new.amount:=a;new.cost:=c;new.ad:=ad;new.manager_fee:=actual_fee;
    new.profit:=a-c-ad-actual_fee;
    new.net:=new.profit+coalesce(new.extra_income,0)-coalesce(new.extra_expense,0)-coalesce(new.fixed_total,0);
    -- Keep existing report rows, enriching the order's snapshot with the complete list.
    if jsonb_typeof(to_jsonb(new.orders_json))='array' then
      new.orders_json:=(select coalesce(jsonb_agg(case when o.id is not null and jsonb_array_length(o.extra_items)>0 then
        j||jsonb_build_object('product',o.product_name||' + '||(select string_agg(x->>'product_name',' + ') from jsonb_array_elements(o.extra_items) x),
        'qty',o.qty+(select coalesce(sum((x->>'qty')::numeric),0) from jsonb_array_elements(o.extra_items) x),
        'amount',coalesce(o.qty,0)*coalesce(o.price_per_unit,0)+case when o.design_included then 0 else coalesce(o.design_qty,0)*coalesce(o.design_price_per_unit,0) end+
          (select coalesce(sum((x->>'qty')::numeric*(x->>'price_per_unit')::numeric+case when (x->>'design_included')::boolean then 0 else (x->>'design_qty')::numeric*coalesce((x->>'design_price_per_unit')::numeric,0) end),0) from jsonb_array_elements(o.extra_items) x),
        'extra_items',o.extra_items) else j end order by ord),'[]'::jsonb)
        from jsonb_array_elements(to_jsonb(new.orders_json)) with ordinality t(j,ord)
        left join public.orders o on o.order_no::text=j->>'order_no'
          and date_trunc('month',o.created_at::timestamptz at time zone 'Europe/Moscow')::date=p);
    end if;
  return new;
end;
$$;
revoke all on function olivka_private.payroll_report_totals() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
