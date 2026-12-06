-- OLIVKA CRM: manager earnings, payments and monthly salary.
-- Run once in Supabase SQL Editor as the project owner. Transactional and retry-safe.
begin;

create schema if not exists olivka_private;
revoke all on schema olivka_private from public, anon, authenticated;

create table if not exists olivka_private.payroll_config (
  singleton boolean primary key default true check(singleton),
  start_period date not null
);
insert into olivka_private.payroll_config(singleton,start_period)
values(true,date_trunc('month',now() at time zone 'Europe/Moscow')::date)
on conflict(singleton) do nothing;

create table if not exists olivka_private.payroll_staff (
  manager_id uuid primary key,
  start_period date not null,
  fixed_amount numeric(14,2) not null default 10000 check(fixed_amount>=0)
);
insert into olivka_private.payroll_staff(manager_id,start_period)
select p.user_id,c.start_period from public.profiles p cross join olivka_private.payroll_config c
where p.role='manager' on conflict(manager_id) do nothing;

create table if not exists olivka_private.payroll_orders (
  order_id uuid primary key,
  product_id uuid,
  order_no text,
  period date not null,
  fee_type text not null,
  fee_rate numeric not null,
  design_rate numeric,
  credited_manager uuid,
  fee_amount numeric not null default 0,
  design_amount numeric not null default 0,
  estimated boolean not null default false,
  deleted boolean not null default false
);
create table if not exists olivka_private.payroll_entries (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null,
  kind text not null check(kind in ('fixed','order','design','payment','adjustment')),
  amount numeric not null check(amount<>0),
  period date not null,
  occurred_on date not null,
  order_id uuid,
  order_no text,
  note text not null default '',
  estimated boolean not null default false,
  request_id uuid unique,
  created_at timestamptz not null default now()
);
create unique index if not exists payroll_fixed_once
  on olivka_private.payroll_entries(manager_id,period) where kind='fixed';
create index if not exists payroll_entries_manager_period
  on olivka_private.payroll_entries(manager_id,period,created_at desc);
revoke all on olivka_private.payroll_config, olivka_private.payroll_staff,
  olivka_private.payroll_orders, olivka_private.payroll_entries from public, anon, authenticated;

create or replace function olivka_private.payroll_today()
returns date language sql stable set search_path=''
as $$ select (now() at time zone 'Europe/Moscow')::date $$;

create or replace function olivka_private.payroll_period(raw text)
returns date language plpgsql immutable set search_path=''
as $$
begin
  if raw is null or left(raw,7) !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then return null; end if;
  return (left(raw,7)||'-01')::date;
end;
$$;

create or replace function olivka_private.payroll_is_owner()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.profiles where user_id=auth.uid() and role='owner') $$;

create or replace function olivka_private.payroll_register_staff()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if new.role='manager' then
    insert into olivka_private.payroll_staff(manager_id,start_period)
    values(new.user_id,date_trunc('month',olivka_private.payroll_today())::date)
    on conflict(manager_id) do nothing;
  end if;
  return new;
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
      st.fee_type:=coalesce(prod.manager_fee_type::text,'fixed');
      st.fee_rate:=coalesce(prod.manager_fee_value,0);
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

create or replace function olivka_private.payroll_order_trigger()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if tg_op='DELETE' then
    perform olivka_private.payroll_sync_order(old,true,false);
    return old;
  end if;
  if auth.uid() is not null and not olivka_private.payroll_is_owner() then
    if tg_op='INSERT' then
      if new.manager_id is distinct from auth.uid() then
        raise exception 'Менеджер может создавать только свои заказы' using errcode='42501';
      end if;
    elsif new.manager_id is distinct from old.manager_id then
      raise exception 'Ответственного меняет только владелец' using errcode='42501';
    end if;
  end if;
  perform olivka_private.payroll_sync_order(new,false,false);
  return new;
end;
$$;

create or replace function olivka_private.payroll_close_period(p date)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if p is null or p>=date_trunc('month',olivka_private.payroll_today())::date then return; end if;
  insert into olivka_private.payroll_entries(manager_id,kind,amount,period,occurred_on,note)
  select s.manager_id,'fixed',s.fixed_amount,p,olivka_private.payroll_today(),'Фиксированная оплата за закрытый месяц'
  from olivka_private.payroll_staff s join public.profiles pr on pr.user_id=s.manager_id
  where pr.role='manager' and s.start_period<=p and s.fixed_amount>0
  on conflict do nothing;
end;
$$;

-- Saved reports created after activation include actual order remuneration plus design.
-- Fixed salary is already in the existing fixed_expenses budget, not subtracted again.
create or replace function olivka_private.payroll_report_totals()
returns trigger language plpgsql security definer set search_path=''
as $$
declare p date; start_value date; actual_fee numeric; delta numeric;
begin
  p:=olivka_private.payroll_period(new.period::text);
  select start_period into start_value from olivka_private.payroll_config where singleton;
  if p is null or p<start_value then return new; end if;
  select coalesce(sum(amount),0) into actual_fee from olivka_private.payroll_entries
    where period=p and kind in ('order','design');
  delta:=coalesce(new.manager_fee,0)-actual_fee;
  new.manager_fee:=actual_fee;
  new.profit:=new.profit+delta;
  new.net:=new.net+delta;
  return new;
end;
$$;

create or replace function olivka_private.payroll_report_closed()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  perform olivka_private.payroll_close_period(olivka_private.payroll_period(new.period::text));
  return new;
end;
$$;

-- Single source of truth for both roles; no catalog costs or other employees' data
-- are returned to a manager. Explicit authorization on every RPC.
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
      coalesce(sum(e.amount) filter(where e.kind in ('fixed','order','design')),0) as earned,
      -coalesce(sum(e.amount) filter(where e.kind='payment'),0) as paid,
      coalesce(sum(e.amount) filter(where e.kind='adjustment'),0) as adjustments,
      coalesce(sum(e.amount) filter(where e.kind='fixed' and e.period=selected_period),0) as month_fixed,
      coalesce(sum(e.amount) filter(where e.kind='order' and e.period=selected_period),0) as month_orders,
      coalesce(sum(e.amount) filter(where e.kind='design' and e.period=selected_period),0) as month_design,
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

create or replace function public.olivka_payroll_record(
  p_manager uuid,p_kind text,p_amount numeric,p_date date,p_note text,p_request uuid
) returns uuid language plpgsql security definer set search_path=''
as $$
declare entry_id uuid; signed_amount numeric; prev olivka_private.payroll_entries%rowtype;
begin
  if auth.uid() is null or not olivka_private.payroll_is_owner() then raise exception 'Только владелец' using errcode='42501'; end if;
  if not exists(select 1 from olivka_private.payroll_staff where manager_id=p_manager) then raise exception 'Менеджер не найден'; end if;
  if p_kind not in ('payment','adjustment') or p_kind is null or p_amount is null or p_amount=0
     or p_amount::text in ('NaN','Infinity','-Infinity') or abs(p_amount)>1000000000 or p_amount<>round(p_amount,2)
     or (p_kind='payment' and p_amount<0) or p_date is null or p_date>olivka_private.payroll_today()
     or p_request is null or length(coalesce(p_note,''))>500
     or (p_kind='adjustment' and length(trim(coalesce(p_note,'')))=0) then
    raise exception 'Проверьте сумму, дату и комментарий' using errcode='22023';
  end if;
  signed_amount:=case when p_kind='payment' then -p_amount else p_amount end;
  insert into olivka_private.payroll_entries(manager_id,kind,amount,period,occurred_on,note,request_id)
  values(p_manager,p_kind,signed_amount,date_trunc('month',p_date)::date,p_date,trim(coalesce(p_note,'')),p_request)
  on conflict(request_id) do nothing returning id into entry_id;
  if entry_id is null then
    select * into prev from olivka_private.payroll_entries where request_id=p_request;
    if prev.manager_id is distinct from p_manager or prev.kind is distinct from p_kind
      or prev.amount is distinct from signed_amount or prev.occurred_on is distinct from p_date
      or prev.note is distinct from trim(coalesce(p_note,'')) then
      raise exception 'Этот запрос уже зарегистрирован с другими данными';
    end if;
    return prev.id;
  end if;
  insert into public.notifications(user_id,title,body)
  values(p_manager,case when p_kind='payment' then 'Выплата зарплаты' else 'Корректировка начисления' end,
    signed_amount::text||' ₽'||case when trim(coalesce(p_note,''))='' then '' else ' · '||trim(p_note) end);
  return entry_id;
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
    'design_rate',o.design_rate,'manager',o.credited_manager,'estimated',o.estimated
  )),'{}'::jsonb) into result from olivka_private.payroll_orders o
  where not o.deleted and (p_order is null or o.order_id=p_order);
  return result;
end;
$$;

revoke all on function public.olivka_payroll_overview(uuid,text,boolean),
  public.olivka_payroll_record(uuid,text,numeric,date,text,uuid),
  public.olivka_payroll_order_economics(uuid) from public,anon,authenticated;
grant execute on function public.olivka_payroll_overview(uuid,text,boolean),
  public.olivka_payroll_record(uuid,text,numeric,date,text,uuid),
  public.olivka_payroll_order_economics(uuid) to authenticated;
revoke all on function olivka_private.payroll_today(), olivka_private.payroll_period(text),
  olivka_private.payroll_is_owner(), olivka_private.payroll_register_staff(),
  olivka_private.payroll_sync_order(public.orders,boolean,boolean), olivka_private.payroll_order_trigger(),
  olivka_private.payroll_close_period(date), olivka_private.payroll_report_totals(), olivka_private.payroll_report_closed()
  from public,anon,authenticated;

-- Lock the two existing tables only during the atomic installation/backfill.
lock table public.orders in share row exclusive mode;
lock table public.monthly_reports in share row exclusive mode;
drop trigger if exists olivka_payroll_register on public.profiles;
create trigger olivka_payroll_register after insert or update of role on public.profiles
for each row execute function olivka_private.payroll_register_staff();
drop trigger if exists olivka_payroll_order on public.orders;
create trigger olivka_payroll_order after insert or update or delete on public.orders
for each row execute function olivka_private.payroll_order_trigger();
drop trigger if exists olivka_payroll_report_totals on public.monthly_reports;
create trigger olivka_payroll_report_totals before insert or update on public.monthly_reports
for each row execute function olivka_private.payroll_report_totals();
drop trigger if exists olivka_payroll_report_closed on public.monthly_reports;
create trigger olivka_payroll_report_closed after insert or update on public.monthly_reports
for each row execute function olivka_private.payroll_report_closed();

-- Only the current activation month is reconstructed; older balances can be
-- entered as a signed adjustment, never automatically presumed unpaid.
do $$
declare o public.orders%rowtype; r record; start_value date;
begin
  select start_period into start_value from olivka_private.payroll_config where singleton;
  for o in select ord.* from public.orders ord
    where (ord.created_at::timestamptz at time zone 'Europe/Moscow')::date>=start_value
      and not exists(select 1 from olivka_private.payroll_orders po where po.order_id=ord.id)
  loop
    perform olivka_private.payroll_sync_order(o,false,true);
  end loop;
  for r in select period from public.monthly_reports
    where olivka_private.payroll_period(period::text)>=start_value
  loop
    perform olivka_private.payroll_close_period(olivka_private.payroll_period(r.period::text));
  end loop;
end;
$$;
notify pgrst,'reload schema';
commit;
