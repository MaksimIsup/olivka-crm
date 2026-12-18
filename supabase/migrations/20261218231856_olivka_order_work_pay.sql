-- Schema-only install: no rewrite or backfill of existing orders or payroll history.
begin;

set local lock_timeout='3s';
set local statement_timeout='25s';
do $preflight$
begin
  if exists (
    select 1 from (values
      ('olivka_private.apply_order_prices()','ab55a96e5945a61c1549bb8ef01ead6f'),
      ('olivka_private.payroll_report_totals()','92f83df9d49392e5621b7c86d324cc23'),
      ('olivka_private.payroll_sync_order(public.orders,boolean,boolean)','12635e1a649c8904df4a4f279d646b38'),
      ('olivka_private.sync_extra_payroll(public.orders,boolean,boolean)','2f0a7873d950cf2003212de1d647b620'),
      ('public.olivka_payroll_order_economics(uuid)','2bfd96ac2d1f55ec7703549f1574ee7d'),
      ('public.olivka_payroll_overview(uuid,text,boolean)','adf27913c490462e53151b6fb5ee4684')
    ) as expected(signature,digest)
    left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(expected.signature)
    where md5(btrim(p.prosrc, chr(10)||chr(13))) is distinct from expected.digest
  ) then raise exception 'Текущая версия начислений отличается от проверенной. Миграция отменена.';
  end if;
end;
$preflight$;

alter table public.orders add column layout_qty integer check(layout_qty between 0 and 100000),
  add column pay_fee boolean, add column pay_design boolean, add column pay_layout boolean,
  add column manager_design_rate_input numeric,
  add column manager_design_rate_apply boolean;
alter table olivka_private.payroll_orders add column layout_amount numeric not null default 0;
alter table olivka_private.payroll_entries drop constraint payroll_entries_kind_check;
alter table olivka_private.payroll_entries add constraint payroll_entries_kind_check
  check(kind in ('fixed','order','design','layout','payment','adjustment'));
create table olivka_private.order_design_pay_override(order_id uuid primary key, rate numeric(14,2) not null check(rate>=0));
revoke all on olivka_private.order_design_pay_override from public,anon,authenticated;

create function olivka_private.guard_order_work_fields() returns trigger
language plpgsql security definer set search_path=''
as $$
declare owner_role boolean := coalesce(olivka_private.payroll_is_owner(),false);
begin
  if auth.uid() is not null and not owner_role then
    if coalesce(new.manager_design_rate_apply,false) or new.manager_design_rate_input is not null then
      raise exception 'Ставку дизайна задаёт только владелец' using errcode='42501';
    end if;
    if tg_op='INSERT' then
      if new.pay_fee is false or new.pay_design is false or new.pay_layout is false then
        raise exception 'Начисления отключает только владелец' using errcode='42501';
      end if;
    else
      if new.pay_fee is distinct from old.pay_fee or new.pay_design is distinct from old.pay_design
         or new.pay_layout is distinct from old.pay_layout then
        raise exception 'Начисления меняет только владелец' using errcode='42501';
      end if;
      if coalesce(new.layout_qty,0) is distinct from coalesce(old.layout_qty,0) and old.manager_id is distinct from auth.uid() then
        raise exception 'Количество раскладок можно указать только в своём заказе' using errcode='42501';
      end if;
    end if;
  end if;
  if coalesce(new.manager_design_rate_apply,false) then
    if new.manager_design_rate_input is null then
      delete from olivka_private.order_design_pay_override where order_id=new.id;
    elsif new.manager_design_rate_input::text in ('NaN','Infinity','-Infinity') or
          new.manager_design_rate_input not between 0 and 1000000 or scale(new.manager_design_rate_input)>2 then
      raise exception 'Проверьте ставку дизайна (до двух знаков после запятой)';
    else
      insert into olivka_private.order_design_pay_override(order_id,rate) values(new.id,new.manager_design_rate_input)
        on conflict(order_id) do update set rate=excluded.rate;
    end if;
  end if;
  new.manager_design_rate_input:=null;
  new.manager_design_rate_apply:=null;
  return new;
end;
$$;
revoke all on function olivka_private.guard_order_work_fields() from public,anon,authenticated;
create trigger ac_olivka_guard_order_work before insert or update on public.orders
 for each row execute function olivka_private.guard_order_work_fields();

CREATE OR REPLACE FUNCTION olivka_private.apply_order_prices()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    new.design_price_per_unit := case
      when new.design_qty>0 and not coalesce(catalog_design_included,false)
        and olivka_private.can_set_catalog_prices() then new.design_price_per_unit
      else null end;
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
$function$;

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
      if (item->>'design_qty')::numeric>0 and rate is null and eligible and o.pay_design is not false then raise exception 'У позиции не задан тариф дизайна'; end if;
      if fee_rate<0 or coalesce(rate,0)<0 then raise exception 'Тариф не может быть отрицательным'; end if;
      line_amount:=(item->>'qty')::numeric*(item->>'price_per_unit')::numeric+
        case when (item->>'design_included')::boolean then 0 else (item->>'design_qty')::numeric*coalesce((item->>'design_price_per_unit')::numeric,0) end;
      f:=case when eligible and o.pay_fee is not false then round(case when fee_type='percent' then line_amount*fee_rate/100 else (item->>'qty')::numeric*fee_rate end,2) else 0 end;
      d:=case when eligible and o.pay_design is not false then round((item->>'design_qty')::numeric*coalesce(rate,0),2) else 0 end;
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
  old_layout numeric:=0; new_layout numeric:=0;
  design_override numeric;
  current_period date; entry_period date; reversal_period date;
  explicit_work boolean;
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
  current_period:=date_trunc('month',olivka_private.payroll_today())::date;
  select rate into design_override from olivka_private.order_design_pay_override where order_id=o.id;
  explicit_work:=o.layout_qty is not null or o.pay_fee is not null or o.pay_design is not null or o.pay_layout is not null or design_override is not null;
  if period_value<start_value then
    if not explicit_work or removing then return; end if;
    period_value:=current_period;
  end if;
  day_value:=case when historical then (coalesce(o.created_at::timestamptz,now()) at time zone 'Europe/Moscow')::date else olivka_private.payroll_today() end;
  select * into st from olivka_private.payroll_orders where order_id=o.id for update;
  has_state:=found;
  if has_state then
    old_fee:=st.fee_amount; old_layout:=st.layout_amount;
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
      st.design_rate:=case when explicit_work or o.design_included is true then prod.design_price
        else coalesce(o.design_price_per_unit,prod.design_price) end;
      review_flag:=review_flag or historical or prod.id is null;
    end if;
    -- The customer charge is independent from the manager's design tariff.
    -- For included design the catalog tariff is captured once, even though
    -- the old orders.design_price_per_unit field holds zero.
    if coalesce(o.design_qty,0)>0 then
      if not explicit_work and o.design_included is not true and o.design_price_per_unit is not null then
        st.design_rate:=o.design_price_per_unit;
      elsif st.design_rate is null then
        st.design_rate:=prod.design_price;
      end if;
      if st.design_rate is null and design_override is null and o.pay_design is not false then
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
      if o.pay_fee is false then new_fee:=0; end if;
      new_design:=case when o.pay_design is false then 0 else round(coalesce(o.design_qty,0)*coalesce(design_override,st.design_rate,0),2) end;
      new_layout:=case when o.pay_layout is false then 0 else coalesce(o.layout_qty,0)*40 end;
    end if;
  end if;

  extras:=olivka_private.sync_extra_payroll(o,removing,recipient is not null);
  if recipient is not null then
    new_fee:=new_fee+coalesce((extras->>'fee')::numeric,0);
    new_design:=new_design+coalesce((extras->>'design')::numeric,0);
  end if;

  -- Explicit work edits on older orders post delta in the current period.
  -- Existing historical statements and payment rows are never rewritten.
  entry_period:=case when explicit_work and period_value<current_period then current_period else period_value end;
  reversal_period:=case when (explicit_work or old_layout<>0) and old_period<current_period then current_period else old_period end;
  -- Append corrections, never delete the financial history.
  if old_recipient is not null and old_recipient is distinct from recipient then
    insert into olivka_private.payroll_entries(manager_id,kind,amount,period,occurred_on,order_id,order_no,note,estimated)
    select old_recipient,v.kind,v.amount,reversal_period,day_value,o.id,old_no,
      case when removing then 'Удаление заказа' when o.stage='cancelled' then 'Отмена заказа' else 'Смена ответственного' end,review_flag
    from (values('order',-old_fee),('design',-old_design),('layout',-old_layout)) v(kind,amount) where v.amount<>0;
    old_fee:=0; old_design:=0; old_layout:=0;
  end if;
  if recipient is not null then
    insert into olivka_private.payroll_entries(manager_id,kind,amount,period,occurred_on,order_id,order_no,note,estimated)
    select recipient,v.kind,v.amount,entry_period,day_value,o.id,o.order_no::text,
      case when historical then 'Начальное начисление по действующему тарифу — проверьте'
        when has_state then 'Изменение заказа' else 'Новый заказ' end,review_flag
    from (values('order',new_fee-old_fee),('design',new_design-old_design),('layout',new_layout-old_layout)) v(kind,amount) where v.amount<>0;
  end if;
  insert into olivka_private.payroll_orders(order_id,product_id,order_no,period,fee_type,fee_rate,design_rate,
    credited_manager,fee_amount,design_amount,layout_amount,estimated,deleted)
  values(o.id,o.product_id,o.order_no::text,period_value,st.fee_type,st.fee_rate,st.design_rate,
    recipient,new_fee,new_design,new_layout,review_flag,removing)
  on conflict(order_id) do update set
    product_id=excluded.product_id,order_no=excluded.order_no,period=excluded.period,
    fee_type=excluded.fee_type,fee_rate=excluded.fee_rate,design_rate=excluded.design_rate,
    credited_manager=excluded.credited_manager,fee_amount=excluded.fee_amount,design_amount=excluded.design_amount,
    layout_amount=excluded.layout_amount,estimated=excluded.estimated,deleted=excluded.deleted;
end;
$$;

create or replace function public.olivka_payroll_overview(
  p_manager uuid default null, p_period text default null, p_history boolean default true
) returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare actor uuid:=auth.uid(); owner_role boolean; selected_period date; accounts jsonb; operations jsonb; start_value date;
begin
  if actor is null or not exists(select 1 from public.profiles where user_id=actor and role in ('owner','manager')) then
    raise exception 'Нет доступа' using errcode='42501';
  end if;
  owner_role:=olivka_private.payroll_is_owner();
  if not owner_role then
    if p_manager is not null and p_manager<>actor then raise exception 'Нет доступа' using errcode='42501'; end if;
    p_manager:=actor;
  end if;
  selected_period:=coalesce(olivka_private.payroll_period(p_period),date_trunc('month',olivka_private.payroll_today())::date);
  select start_period into start_value from olivka_private.payroll_config where singleton;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.name),'[]'::jsonb) into accounts
  from (
    select s.manager_id,pr.full_name as name,s.fixed_amount,
      coalesce(sum(e.amount),0) as balance,
      coalesce(sum(e.amount) filter(where e.kind in ('fixed','order','design','layout')),0) as earned,
      -coalesce(sum(e.amount) filter(where e.kind='payment'),0) as paid,
      coalesce(sum(e.amount) filter(where e.kind='adjustment'),0) as adjustments,
      coalesce(sum(e.amount) filter(where e.kind='fixed' and e.period=selected_period),0) as month_fixed,
      coalesce(sum(e.amount) filter(where e.kind='order' and e.period=selected_period),0) as month_orders,
      coalesce(sum(e.amount) filter(where e.kind='design' and e.period=selected_period),0) as month_design,
      coalesce(sum(e.amount) filter(where e.kind='layout' and e.period=selected_period),0) as month_layout,
      -coalesce(sum(e.amount) filter(where e.kind='payment' and e.period=selected_period),0) as month_paid,
      coalesce(sum(e.amount) filter(where e.kind='adjustment' and e.period=selected_period),0) as month_adjustments,
      (select count(*) from olivka_private.payroll_orders po where po.credited_manager=s.manager_id and po.estimated and not po.deleted) as review_count
    from olivka_private.payroll_staff s join public.profiles pr on pr.user_id=s.manager_id
    left join olivka_private.payroll_entries e on e.manager_id=s.manager_id
    where (p_manager is null or s.manager_id=p_manager)
    group by s.manager_id,pr.full_name,s.fixed_amount
  ) a;
  if p_history then
    select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc,h.id),'[]'::jsonb) into operations
    from (select e.id,e.manager_id,e.kind,e.amount,e.period,e.occurred_on,e.order_id,e.order_no,e.note,e.estimated,e.created_at
      from olivka_private.payroll_entries e
      where (p_manager is null or e.manager_id=p_manager) and (p_period is null or e.period=selected_period)
      order by e.created_at desc,e.id limit 200) h;
  else operations:='[]'::jsonb; end if;
  return jsonb_build_object('period',to_char(selected_period,'YYYY-MM'),'start_period',to_char(start_value,'YYYY-MM'),
    'accounts',accounts,'operations',operations);
end;
$$;

create or replace function public.olivka_payroll_order_economics(p_order uuid default null)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare result jsonb;
begin
  if auth.uid() is null or not olivka_private.payroll_is_owner() then raise exception 'Только владелец' using errcode='42501'; end if;
  select coalesce(jsonb_object_agg(o.order_id::text,jsonb_build_object(
    'fee',o.fee_amount,'design',o.design_amount,'layout',o.layout_amount,'manager_design_override',v.rate,'fee_type',o.fee_type,'fee_rate',o.fee_rate,
    'design_rate',o.design_rate,'manager',o.credited_manager,'estimated',o.estimated,
    'extra',coalesce(x.items,'{}'::jsonb),'base_fee',o.fee_amount-coalesce(x.fee,0),'base_design',o.design_amount-coalesce(x.design,0)
  )),'{}'::jsonb) into result from olivka_private.payroll_orders o left join olivka_private.extra_payroll x on x.order_id=o.order_id left join olivka_private.order_design_pay_override v on v.order_id=o.order_id
  where not o.deleted and (p_order is null or o.order_id=p_order);
  return result;
end;
$$;

create or replace function olivka_private.payroll_report_totals()
returns trigger language plpgsql security definer set search_path=''
as $$
declare p date; start_value date; actual_fee numeric;
  a numeric;c numeric;ad numeric;
begin
  p:=olivka_private.payroll_period(new.period::text);
  select start_period into start_value from olivka_private.payroll_config where singleton;
  if p is null or p<start_value then return new; end if;
  select coalesce(sum(amount),0) into actual_fee from olivka_private.payroll_entries where period=p and kind in ('order','design','layout');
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
    ) select coalesce(sum(amount),0),coalesce(sum(cost),0),coalesce(sum(per_order.ad),0) into a,c,ad from per_order;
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
notify pgrst,'reload schema';
commit;
