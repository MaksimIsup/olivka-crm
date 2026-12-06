-- Combined: multiple products, quantity tiers and manager fee by customer source.
-- Requires manager payroll migration 20261206010000.
begin;
lock table public.orders in share row exclusive mode;
lock table public.monthly_reports in share row exclusive mode;
do $$
begin
  if to_regclass('olivka_private.payroll_orders') is null
     or to_regprocedure('olivka_private.payroll_sync_order(public.orders,boolean,boolean)') is null
     or to_regprocedure('olivka_private.can_set_catalog_prices()') is null then
    raise exception 'Сначала установите миграцию зарплаты 20261206010000_manager_payroll.sql';
  end if;
end;
$$;

alter table public.orders add column if not exists extra_items jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists price_tier_snapshot jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists customer_source text check(customer_source in ('inbound','found'));
alter table public.products add column if not exists price_tiers jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists manager_inbound_percent numeric;
alter table public.products add column if not exists manager_found_percent numeric;

-- Thresholds have implicit upper limits (next minimum minus one).
create or replace function olivka_private.tier_price(tiers jsonb,qty numeric,base numeric)
returns numeric language sql immutable set search_path='' as $$
  select coalesce((select (v->>'price')::numeric from jsonb_array_elements(coalesce(tiers,'[]'::jsonb)) v
    where (v->>'min')::numeric<=qty order by (v->>'min')::numeric desc limit 1),base)
$$;

create or replace function olivka_private.guard_tier_catalog()
returns trigger language plpgsql security definer set search_path='' as $$
declare j jsonb; threshold numeric; price numeric; prev numeric:=0; canonical jsonb:='[]'::jsonb;
begin
  if tg_op='INSERT' then
    if (new.price_tiers<>'[]'::jsonb or new.manager_inbound_percent is not null or new.manager_found_percent is not null)
      and not olivka_private.can_set_catalog_prices() then raise exception 'Тарифы меняет только владелец' using errcode='42501'; end if;
  elsif (new.price_tiers is distinct from old.price_tiers or new.manager_inbound_percent is distinct from old.manager_inbound_percent or new.manager_found_percent is distinct from old.manager_found_percent)
    and not olivka_private.can_set_catalog_prices() then raise exception 'Тарифы меняет только владелец' using errcode='42501';
  end if;
  if jsonb_typeof(new.price_tiers)<>'array' or jsonb_array_length(new.price_tiers)>100 then raise exception 'Некорректная сетка цен'; end if;
  if (new.manager_inbound_percent is null) <> (new.manager_found_percent is null)
    or (new.manager_inbound_percent is not null and (new.manager_inbound_percent not between 0 and 100 or new.manager_found_percent not between 0 and 100)) then
    raise exception 'Укажите оба процента от 0 до 100 или оставьте оба пустыми';
  end if;
  for j in select value from jsonb_array_elements(new.price_tiers) order by (value->>'min')::numeric loop
    threshold:=(j->>'min')::numeric;price:=(j->>'price')::numeric;
    if threshold is null or threshold<>trunc(threshold) or threshold<=prev or threshold>2147483647
       or (prev=0 and threshold<>1) or price is null or price<=0 or price>1000000000 or price<>round(price,2) then
      raise exception 'Сетка должна начинаться с 1; тиражи уникальны, цены положительны';
    end if;
    canonical:=canonical||jsonb_build_array(jsonb_build_object('min',threshold,'price',price));prev:=threshold;
  end loop;
  new.price_tiers:=canonical;
  if jsonb_array_length(canonical)>0 then new.sale_price:=(canonical->0->>'price')::numeric;end if;
  return new;
end;
$$;
drop trigger if exists olivka_guard_tier_catalog on public.products;
create trigger olivka_guard_tier_catalog before insert or update on public.products for each row execute function olivka_private.guard_tier_catalog();

-- Customer price schedule is public to authenticated CRM staff; commission settings stay in the owner's catalog.
create or replace function public.olivka_catalog_price_tiers()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where user_id=auth.uid() and role in ('owner','manager')) then raise exception 'Нет доступа' using errcode='42501';end if;
  select coalesce(jsonb_object_agg(id::text,price_tiers),'{}'::jsonb) into result from public.products where active;
  return result;
end;
$$;
revoke all on function public.olivka_catalog_price_tiers() from public,anon,authenticated;
grant execute on function public.olivka_catalog_price_tiers() to authenticated;

-- Runs after the original catalog-price trigger. Freeze the entire schedule on creation,
-- so editing quantity later uses the original schedule, not a changed catalog.
create or replace function olivka_private.apply_order_tiers()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    select price_tiers into new.price_tier_snapshot from public.products where id=new.product_id;
    new.price_tier_snapshot:=coalesce(new.price_tier_snapshot,'[]'::jsonb);
    new.customer_source:=coalesce(new.customer_source,'inbound');
  else
    if new.customer_source is distinct from old.customer_source then raise exception 'Источник клиента фиксируется при создании заказа';end if;
    if new.product_id is distinct from old.product_id then
      select price_tiers into new.price_tier_snapshot from public.products where id=new.product_id;
      new.price_tier_snapshot:=coalesce(new.price_tier_snapshot,'[]'::jsonb);
    else new.price_tier_snapshot:=old.price_tier_snapshot;end if;
  end if;
  new.price_per_unit:=olivka_private.tier_price(new.price_tier_snapshot,new.qty,new.price_per_unit);
  return new;
end;
$$;
drop trigger if exists zz_olivka_apply_order_tiers on public.orders;
create trigger zz_olivka_apply_order_tiers before insert or update on public.orders for each row execute function olivka_private.apply_order_tiers();

create or replace function olivka_private.has_source_fee(p public.products,source text)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(source in ('inbound','found') and p.manager_inbound_percent is not null and p.manager_found_percent is not null,false)
$$;
create or replace function olivka_private.source_fee(p public.products,source text)
returns numeric language sql immutable set search_path='' as $$
  select case when olivka_private.has_source_fee(p,source) then case when source='found' then p.manager_found_percent else p.manager_inbound_percent end
    else coalesce(p.manager_fee_value,0) end
$$;
revoke all on function olivka_private.tier_price(jsonb,numeric,numeric),olivka_private.guard_tier_catalog(),
  olivka_private.apply_order_tiers(),olivka_private.has_source_fee(public.products,text),olivka_private.source_fee(public.products,text) from public,anon,authenticated;

create table if not exists olivka_private.extra_payroll(
  order_id uuid primary key,
  items jsonb not null default '{}'::jsonb,
  fee numeric not null default 0,
  design numeric not null default 0
);
revoke all on olivka_private.extra_payroll from public,anon,authenticated;
-- Only grant the new column if the same role may already access ordinary order fields.
do $$
declare grantee name; privilege text;
begin
  for grantee in select rolname from pg_catalog.pg_roles where rolname in ('authenticated','service_role') loop
    foreach privilege in array array['SELECT','INSERT','UPDATE'] loop
      if pg_catalog.has_column_privilege(grantee,'public.orders','qty',privilege) then
        execute format('grant %s (extra_items,price_tier_snapshot,customer_source) on public.orders to %I',privilege,grantee);
      end if;
    end loop;
  end loop;
end;
$$;

-- Store prices server-side from the catalog. Existing position prices are preserved.
create or replace function olivka_private.validate_extra_items()
returns trigger language plpgsql security definer set search_path=''
as $$
declare
  item jsonb; prior jsonb; normalized jsonb:='[]'::jsonb;
  line uuid; pid uuid; qty numeric; designs numeric;
  prod public.products%rowtype; price numeric; design_rate numeric;
  included boolean; label text; seen uuid[]:='{}'::uuid[]; tiers jsonb;
begin
  if tg_op='UPDATE' and new.extra_items is not distinct from old.extra_items then return new; end if;
  if new.extra_items is null or jsonb_typeof(new.extra_items)<>'array'
    or jsonb_array_length(new.extra_items)>49 then raise exception 'Допустимо до 50 позиций в заказе' using errcode='23514'; end if;
  for item in select value from jsonb_array_elements(new.extra_items) loop
    if jsonb_typeof(item)<>'object' then raise exception 'Некорректная позиция' using errcode='23514'; end if;
    line:=(item->>'line_id')::uuid;
    pid:=(item->>'product_id')::uuid;
    qty:=(item->>'qty')::numeric;
    designs:=coalesce((item->>'design_qty')::numeric,0);
    if line is null or pid is null or line=any(seen) or qty is null
      or qty<1 or qty>2147483647 or qty<>trunc(qty)
      or designs<0 or designs>2147483647 or designs<>trunc(designs) then
      raise exception 'Проверьте товар и количество' using errcode='23514';
    end if;
    seen:=array_append(seen,line);
    prior:=null;
    if tg_op='UPDATE' then
      select value into prior from jsonb_array_elements(old.extra_items) where value->>'line_id'=line::text;
    end if;
    select * into prod from public.products where id=pid;
    if prior is not null then
      if (prior->>'product_id')::uuid is distinct from pid then raise exception 'Чтобы заменить товар, удалите позицию и добавьте новую'; end if;
      label:=prior->>'product_name'; price:=(prior->>'price_per_unit')::numeric; tiers:=coalesce(prior->'price_tier_snapshot','[]'::jsonb);
      included:=coalesce((prior->>'design_included')::boolean,false);
      design_rate:=(prior->>'design_price_per_unit')::numeric;
      if not included and designs>0 and design_rate is null then design_rate:=prod.design_price; end if;
    else
      if prod.id is null or not coalesce(prod.active,false) then raise exception 'Товар недоступен'; end if;
      label:=prod.name;price:=prod.sale_price;included:=coalesce(prod.design_included,false);tiers:=prod.price_tiers;
      design_rate:=case when included then 0 else prod.design_price end;
      if designs>0 and prod.design_price is null then raise exception 'У товара не задан тариф дизайна'; end if;
    end if;
    price:=olivka_private.tier_price(tiers,qty,price);
    if price is null or price<=0 or (designs>0 and not included and design_rate is null) then
      raise exception 'У товара не задана цена или тариф дизайна';
    end if;
    normalized:=normalized||jsonb_build_array(jsonb_build_object(
      'line_id',line,'product_id',pid,'product_name',label,'qty',qty,'price_per_unit',price,
      'design_qty',designs,'design_price_per_unit',design_rate,'design_included',included,'price_tier_snapshot',tiers
    ));
  end loop;
  new.extra_items:=normalized;
  return new;
end;
$$;
drop trigger if exists olivka_validate_extra_items on public.orders;
create trigger olivka_validate_extra_items before insert or update of extra_items on public.orders
for each row execute function olivka_private.validate_extra_items();

-- Private per-position rates; client sees only the catalog price, not internal fees.
create or replace function olivka_private.sync_extra_payroll(o public.orders,removing boolean,eligible boolean)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  prev jsonb; next_items jsonb:='{}'::jsonb; item jsonb; saved jsonb;
  prod public.products%rowtype; line text; fee_type text; fee_rate numeric; rate numeric;
  line_amount numeric; f numeric; d numeric; total_fee numeric:=0; total_design numeric:=0;
begin
  select items into prev from olivka_private.extra_payroll where order_id=o.id for update;
  if not removing then
    for item in select value from jsonb_array_elements(coalesce(o.extra_items,'[]'::jsonb)) loop
      line:=item->>'line_id'; saved:=prev->line;
      select * into prod from public.products where id=(item->>'product_id')::uuid;
      fee_type:=coalesce(saved->>'fee_type',case when olivka_private.has_source_fee(prod,o.customer_source) then 'percent' else prod.manager_fee_type::text end,'fixed');
      fee_rate:=coalesce((saved->>'fee_rate')::numeric,olivka_private.source_fee(prod,o.customer_source),0);
      rate:=case when (item->>'design_included')::boolean then coalesce((saved->>'design_rate')::numeric,prod.design_price)
        else coalesce((item->>'design_price_per_unit')::numeric,(saved->>'design_rate')::numeric,prod.design_price) end;
      if (item->>'design_qty')::numeric>0 and rate is null and eligible then raise exception 'У позиции не задан тариф дизайна'; end if;
      if fee_rate<0 or coalesce(rate,0)<0 then raise exception 'Тариф не может быть отрицательным'; end if;
      line_amount:=(item->>'qty')::numeric*(item->>'price_per_unit')::numeric+
        case when (item->>'design_included')::boolean then 0 else (item->>'design_qty')::numeric*coalesce((item->>'design_price_per_unit')::numeric,0) end;
      f:=case when eligible then round(case when fee_type='percent' then line_amount*fee_rate/100 else (item->>'qty')::numeric*fee_rate end,2) else 0 end;
      d:=case when eligible then round((item->>'design_qty')::numeric*coalesce(rate,0),2) else 0 end;
      next_items:=next_items||jsonb_build_object(line,jsonb_build_object('fee_type',fee_type,'fee_rate',fee_rate,'design_rate',rate,'fee',f,'design',d,'manager',case when eligible then o.manager_id else null end));
      total_fee:=total_fee+f;total_design:=total_design+d;
    end loop;
  end if;
  insert into olivka_private.extra_payroll(order_id,items,fee,design) values(o.id,next_items,total_fee,total_design)
  on conflict(order_id) do update set items=excluded.items,fee=excluded.fee,design=excluded.design;
  return jsonb_build_object('fee',total_fee,'design',total_design);
end;
$$;

create or replace function olivka_private.payroll_sync_order(
  o public.orders, removing boolean, historical boolean
) returns void language plpgsql security definer set search_path=''
as $$
declare
  st olivka_private.payroll_orders%rowtype;
  prod public.products%rowtype;
  has_state boolean;
  period_value date;
  start_value date;
  recipient uuid;
  new_fee numeric:=0;
  new_design numeric:=0;
  old_fee numeric:=0;
  old_design numeric:=0;
  old_recipient uuid;
  total_price numeric;
  old_period date;
  old_no text;
  day_value date;
  review_flag boolean:=false;
  extras jsonb;
begin
  select start_period into start_value from olivka_private.payroll_config where singleton;
  period_value:=date_trunc('month',coalesce(o.created_at::timestamptz,now()) at time zone 'Europe/Moscow')::date;
  if period_value<start_value then return; end if;
  day_value:=case when historical then (coalesce(o.created_at::timestamptz,now()) at time zone 'Europe/Moscow')::date else olivka_private.payroll_today() end;
  select * into st from olivka_private.payroll_orders where order_id=o.id for update;
  has_state:=found;
  if has_state then
    old_fee:=st.fee_amount;
    old_design:=st.design_amount;
    old_recipient:=st.credited_manager;
    old_period:=st.period;
    old_no:=st.order_no;
    review_flag:=st.estimated;
    period_value:=st.period;
  else
    old_period:=period_value;
    old_no:=o.order_no::text;
  end if;
  if removing and not has_state then return; end if;
  if not removing then
    select * into prod from public.products where id=o.product_id;
    if not has_state or st.product_id is distinct from o.product_id then
      st.fee_type:=coalesce(case when olivka_private.has_source_fee(prod,o.customer_source) then 'percent' else prod.manager_fee_type::text end,'fixed');
      st.fee_rate:=olivka_private.source_fee(prod,o.customer_source);
      st.design_rate:=case when o.design_included is true then prod.design_price
        else coalesce(o.design_price_per_unit,prod.design_price) end;
      review_flag:=review_flag or historical or prod.id is null;
    end if;
    -- The customer charge is independent from the manager's design tariff.
    -- For included design the catalog tariff is captured once, even though
    -- the old orders.design_price_per_unit field holds zero.
    if coalesce(o.design_qty,0)>0 then
      if o.design_included is not true and o.design_price_per_unit is not null then
        st.design_rate:=o.design_price_per_unit;
      elsif st.design_rate is null then
        st.design_rate:=prod.design_price;
      end if;
      if st.design_rate is null then
        if historical or (has_state and st.estimated) then review_flag:=true;
        else raise exception 'У товара не задан тариф оплаты дизайна менеджеру' using errcode='23514';
        end if;
      end if;
    end if;
    if st.fee_rate<0 or coalesce(st.design_rate,0)<0 then
      raise exception 'Тарифы менеджера не могут быть отрицательными' using errcode='23514';
    end if;
    if o.stage is distinct from 'cancelled' and exists(
      select 1 from public.profiles p where p.user_id=o.manager_id and p.role='manager'
    ) then
      recipient:=o.manager_id;
      total_price:=coalesce(o.qty,0)*coalesce(o.price_per_unit,0)
        + case when o.design_included is true then 0 else coalesce(o.design_qty,0)*coalesce(o.design_price_per_unit,0) end;
      new_fee:=round(case when st.fee_type='percent' then total_price*st.fee_rate/100
        else coalesce(o.qty,0)*st.fee_rate end,2);
      new_design:=round(coalesce(o.design_qty,0)*coalesce(st.design_rate,0),2);
    end if;
  end if;

  extras:=olivka_private.sync_extra_payroll(o,removing,recipient is not null);
  if recipient is not null then
    new_fee:=new_fee+coalesce((extras->>'fee')::numeric,0);
    new_design:=new_design+coalesce((extras->>'design')::numeric,0);
  end if;

  -- Append corrections, never delete the financial history. UUID is stable even if a number is reused.
  if old_recipient is not null and old_recipient is distinct from recipient then
    insert into olivka_private.payroll_entries(manager_id,kind,amount,period,occurred_on,order_id,order_no,note,estimated)
    select old_recipient,v.kind,v.amount,old_period,day_value,o.id,old_no,
      case when removing then 'Удаление заказа' when o.stage='cancelled' then 'Отмена заказа' else 'Смена ответственного' end,review_flag
    from (values('order',-old_fee),('design',-old_design)) v(kind,amount) where v.amount<>0;
    old_fee:=0; old_design:=0;
  end if;
  if recipient is not null then
    insert into olivka_private.payroll_entries(manager_id,kind,amount,period,occurred_on,order_id,order_no,note,estimated)
    select recipient,v.kind,v.amount,period_value,day_value,o.id,o.order_no::text,
      case when historical then 'Начальное начисление по действующему тарифу — проверьте'
        when has_state then 'Изменение заказа' else 'Новый заказ' end,review_flag
    from (values('order',new_fee-old_fee),('design',new_design-old_design)) v(kind,amount) where v.amount<>0;
  end if;
  insert into olivka_private.payroll_orders(order_id,product_id,order_no,period,fee_type,fee_rate,design_rate,
    credited_manager,fee_amount,design_amount,estimated,deleted)
  values(o.id,o.product_id,o.order_no::text,period_value,st.fee_type,st.fee_rate,st.design_rate,
    recipient,new_fee,new_design,review_flag,removing)
  on conflict(order_id) do update set
    product_id=excluded.product_id,order_no=excluded.order_no,period=excluded.period,
    fee_type=excluded.fee_type,fee_rate=excluded.fee_rate,design_rate=excluded.design_rate,
    credited_manager=excluded.credited_manager,fee_amount=excluded.fee_amount,design_amount=excluded.design_amount,
    estimated=excluded.estimated,deleted=excluded.deleted;
end;
$$;


create or replace function public.olivka_payroll_order_economics(p_order uuid default null)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare result jsonb;
begin
  if auth.uid() is null or not olivka_private.payroll_is_owner() then raise exception 'Только владелец' using errcode='42501'; end if;
  select coalesce(jsonb_object_agg(o.order_id::text,jsonb_build_object(
    'fee',o.fee_amount,'design',o.design_amount,'fee_type',o.fee_type,'fee_rate',o.fee_rate,
    'design_rate',o.design_rate,'manager',o.credited_manager,'estimated',o.estimated,
    'extra',coalesce(x.items,'{}'::jsonb),'base_fee',o.fee_amount-coalesce(x.fee,0),'base_design',o.design_amount-coalesce(x.design,0)
  )),'{}'::jsonb) into result from olivka_private.payroll_orders o left join olivka_private.extra_payroll x on x.order_id=o.order_id
  where not o.deleted and (p_order is null or o.order_id=p_order);
  return result;
end;
$$;


-- Recompute the whole monthly report's totals when it contains multi-position orders.
-- Existing report logic is retained for months without them. Salary is the ledger total.
create or replace function olivka_private.payroll_report_totals()
returns trigger language plpgsql security definer set search_path=''
as $$
declare p date; start_value date; actual_fee numeric; delta numeric;
  a numeric;c numeric;ad numeric;
begin
  p:=olivka_private.payroll_period(new.period::text);
  select start_period into start_value from olivka_private.payroll_config where singleton;
  if p is null or p<start_value then return new; end if;
  select coalesce(sum(amount),0) into actual_fee from olivka_private.payroll_entries where period=p and kind in ('order','design');
  if exists(select 1 from public.orders o where o.stage is distinct from 'cancelled'
    and date_trunc('month',o.created_at::timestamptz at time zone 'Europe/Moscow')::date=p
    and jsonb_array_length(o.extra_items)>0) then
    with lines as (
      select o.product_id,coalesce(o.qty,0)::numeric qty,coalesce(o.price_per_unit,0) price,
        coalesce(o.design_qty,0)::numeric designs,coalesce(o.design_price_per_unit,0) design_price,coalesce(o.design_included,false) included
      from public.orders o where o.stage is distinct from 'cancelled'
        and date_trunc('month',o.created_at::timestamptz at time zone 'Europe/Moscow')::date=p
      union all
      select (j->>'product_id')::uuid,(j->>'qty')::numeric,(j->>'price_per_unit')::numeric,
        (j->>'design_qty')::numeric,coalesce((j->>'design_price_per_unit')::numeric,0),(j->>'design_included')::boolean
      from public.orders o cross join lateral jsonb_array_elements(o.extra_items) j
      where o.stage is distinct from 'cancelled' and date_trunc('month',o.created_at::timestamptz at time zone 'Europe/Moscow')::date=p
    ), vals as (
      select l.qty*l.price+case when l.included then 0 else l.designs*l.design_price end as amount,
        l.qty*(coalesce(pr.unit_cost,0)+coalesce(pr.delivery_cost,0))+
        coalesce((select sum(pc.amount*case when pc.per_unit then l.qty else 1 end) from public.product_costs pc where pc.product_id=l.product_id),0) as cost,
        coalesce(pr.ad_percent,0) as ad_percent
      from lines l left join public.products pr on pr.id=l.product_id
    ) select coalesce(sum(amount),0),coalesce(sum(cost),0),coalesce(sum(amount*ad_percent/100),0) into a,c,ad from vals;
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
  else
    delta:=coalesce(new.manager_fee,0)-actual_fee;
    new.manager_fee:=actual_fee;new.profit:=new.profit+delta;new.net:=new.net+delta;
  end if;
  return new;
end;
$$;
revoke all on function olivka_private.validate_extra_items(),olivka_private.sync_extra_payroll(public.orders,boolean,boolean),
  olivka_private.payroll_sync_order(public.orders,boolean,boolean),olivka_private.payroll_report_totals() from public,anon,authenticated;
revoke all on function public.olivka_payroll_order_economics(uuid) from public,anon,authenticated;
grant execute on function public.olivka_payroll_order_economics(uuid) to authenticated;
-- Consolidate the explicitly approved sticker tariff. Never overwrite an existing
-- consolidated product. Only archive matching legacy variants with identical settings
-- and no additional cost rows. Existing orders and their product references stay intact.
do $$
declare created_id uuid; archived_count integer;
begin
  lock table public.products in share row exclusive mode;
  if exists(select 1 from public.products where lower(trim(name))=lower('Штучные стикеры')) then
    raise notice 'Штучные стикеры уже существуют; не меняем товар и не архивируем старые карточки';
    return;
  end if;
  insert into public.products(name,sale_price,unit_cost,delivery_cost,ad_percent,manager_fee_type,manager_fee_value,design_price,design_included,active,price_tiers,manager_inbound_percent,manager_found_percent)
  values('Штучные стикеры',70,20,0,5,'percent',5,500,false,true,
    '[{"min":1,"price":70},{"min":50,"price":40},{"min":100,"price":37},{"min":150,"price":36},{"min":200,"price":35},{"min":300,"price":30},{"min":500,"price":27},{"min":1000,"price":25}]'::jsonb,5,10)
  returning id into created_id;
  with expected as (
    select regexp_replace(lower(v.prefix||' '||t.suffix),'[[:space:]]+','','g') as normalized_name,
      v.fee,t.price
    from (values ('ЛП пак',10),('пак',5)) v(prefix,fee)
    cross join (values ('из 1 до 50шт',70),('от 50 до 100 шт',40),('от 100 до 150 шт',37),
      ('от 150 до 200 шт',36),('от 200 до 300 шт',35),('от 300 до 500 шт',30),
      ('от 500 до 1000 шт',27),('от 1000 шт',25)) t(suffix,price)
  )
  update public.products p set active=false
  from expected e
  where p.id<>created_id and p.active and regexp_replace(lower(trim(p.name)),'[[:space:]]+','','g')=e.normalized_name
    and p.sale_price=e.price and p.unit_cost=20 and p.delivery_cost=0 and p.ad_percent=5
    and p.manager_fee_type::text='percent' and p.manager_fee_value=e.fee and p.design_price=500
    and p.design_included is false and p.price_tiers='[]'::jsonb
    and p.manager_inbound_percent is null and p.manager_found_percent is null
    and not exists(select 1 from public.product_costs c where c.product_id=p.id);
  get diagnostics archived_count=row_count;
  raise notice 'Создан тарифный товар; архивировано совпадающих карточек: %',archived_count;
end;
$$;

notify pgrst,'reload schema';
commit;
