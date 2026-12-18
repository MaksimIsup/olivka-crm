-- Adds only a new journal and scoped routines. Does not update existing rows at install.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';
create schema olivka_rework_private;
revoke all on schema olivka_rework_private from public, anon, authenticated;
grant usage on schema olivka_rework_private to authenticated;

create table public.production_rework_events (
  request_id uuid not null,
  order_id uuid not null,
  order_ref text,
  from_stage text not null check (from_stage in ('printing','fill')),
  reason text not null check (char_length(reason)<=500),
  recorded_by uuid not null,
  recorded_at timestamptz not null default statement_timestamp(),
  primary key (request_id, order_id)
);
create index production_rework_order_history on public.production_rework_events(order_id, recorded_at desc);
alter table public.production_rework_events enable row level security;
revoke all on public.production_rework_events from public, anon, authenticated;
grant select on public.production_rework_events to authenticated;
create function olivka_rework_private.is_owner()
returns boolean language sql stable security definer set search_path=''
as $$ select auth.uid() is not null and coalesce(olivka_private.payroll_is_owner(),false); $$;
revoke all on function olivka_rework_private.is_owner() from public, anon, authenticated;
grant execute on function olivka_rework_private.is_owner() to authenticated;
create policy production_rework_owner_read on public.production_rework_events
  for select to authenticated using ((select olivka_rework_private.is_owner()));

-- A stage change can invoke existing pricing and payroll triggers. If they
-- alter anything besides stage, abort the whole operation (including audit).
create function olivka_rework_private.protected_state(p_ids uuid[])
returns text language sql volatile security invoker set search_path=''
as $$
  select md5(jsonb_build_array(
    (select jsonb_agg(to_jsonb(o)-'stage' order by o.id) from public.orders o where o.id=any(p_ids)),
    (select jsonb_agg(to_jsonb(p) order by p.order_id) from olivka_private.payroll_orders p where p.order_id=any(p_ids)),
    (select jsonb_agg(to_jsonb(p) order by p.id) from olivka_private.payroll_entries p where p.order_id=any(p_ids)),
    (select jsonb_agg(to_jsonb(p) order by p.order_id) from olivka_private.extra_payroll p where p.order_id=any(p_ids)),
    (select jsonb_agg(to_jsonb(f) order by f.name) from storage.objects f
       where f.bucket_id='order-layouts' and split_part(f.name,'/',1)=any(p_ids::text[]))
  )::text);
$$;
revoke all on function olivka_rework_private.protected_state(uuid[]) from public,anon,authenticated;

create function olivka_rework_private.record(
  p_request uuid,p_orders uuid[],p_reason text
) returns integer
language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason,''));
  v_ids uuid[];
  v_previous uuid[];
  v_count int := 0;
  v_protected text;
  v_order record;
begin
  if v_actor is null or not coalesce(olivka_private.payroll_is_owner(),false) then
    raise exception 'Брак оформляет только владелец' using errcode='42501';
  end if;
  if p_request is null or p_orders is null or coalesce(cardinality(p_orders),0) not between 1 and 100
     or array_position(p_orders,null) is not null or char_length(v_reason)>500 then
    raise exception 'Проверьте список заказов и причину' using errcode='22023';
  end if;
  select array_agg(distinct id order by id) into v_ids from unnest(p_orders) id;
  if cardinality(v_ids) <> cardinality(p_orders) then
    raise exception 'В списке есть одинаковые заказы' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('olivka-rework:'||p_request::text,0));
  select array_agg(order_id order by order_id) into v_previous
    from public.production_rework_events where request_id=p_request;
  if v_previous is not null then
    if v_previous is distinct from v_ids or exists (
      select 1 from public.production_rework_events
      where request_id=p_request and (recorded_by<>v_actor or reason<>v_reason)
    ) then
      raise exception 'Состав операции изменился. Откройте её заново.' using errcode='22023';
    end if;
    return cardinality(v_previous);
  end if;
  for v_order in select id,order_no,stage,created_at from public.orders
      where id=any(v_ids) order by id for update loop
    if v_order.stage not in ('printing','fill') then
      raise exception 'Заказ № % не в Печати или Заливке. Ни один заказ не перенесён.', v_order.order_no using errcode='22023';
    end if;
    if v_order.created_at >= '2026-12-18T21:21:00Z'::timestamptz and not exists (
      select 1 from storage.objects o where o.bucket_id='order-layouts'
        and split_part(o.name,'/',1)=v_order.id::text and split_part(o.name,'/',2)<>''
        and coalesce(o.metadata->>'size','') ~ '^[0-9]*[1-9][0-9]*$'
    ) then
      raise exception 'Заказ № % без макета. Ни один заказ не перенесён.', v_order.order_no using errcode='22023';
    end if;
    insert into public.production_rework_events(request_id,order_id,order_ref,from_stage,reason,recorded_by)
      values(p_request,v_order.id,v_order.order_no::text,v_order.stage::text,v_reason,v_actor);
    v_count := v_count+1;
  end loop;
  if v_count <> cardinality(v_ids) then
    raise exception 'В списке есть недоступный заказ. Ни один заказ не перенесён.' using errcode='22023';
  end if;
  v_protected := olivka_rework_private.protected_state(v_ids);
  update public.orders set stage='print' where id=any(v_ids);
  get diagnostics v_count = row_count;
  if v_count <> cardinality(v_ids) or exists (select 1 from public.orders where id=any(v_ids) and stage is distinct from 'print') then
    raise exception 'Не все этапы подтверждены. Операция отменена.';
  end if;
  if v_protected is distinct from olivka_rework_private.protected_state(v_ids) then
    raise exception 'Изменились не только этапы заказа. Операция отменена.';
  end if;
  return v_count;
end;
$$;
revoke all on function olivka_rework_private.record(uuid,uuid[],text) from public,anon,authenticated;
grant execute on function olivka_rework_private.record(uuid,uuid[],text) to authenticated;

create function public.olivka_record_production_rework(p_request uuid,p_orders uuid[],p_reason text default '')
returns integer language sql security invoker set search_path=''
as $$ select olivka_rework_private.record(p_request,p_orders,p_reason); $$;
revoke all on function public.olivka_record_production_rework(uuid,uuid[],text) from public,anon,authenticated;
grant execute on function public.olivka_record_production_rework(uuid,uuid[],text) to authenticated;
commit;
