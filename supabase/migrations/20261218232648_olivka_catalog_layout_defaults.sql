begin;
set local lock_timeout='3s';
set local statement_timeout='25s';
alter table public.products add column layout_pay_rate numeric check(layout_pay_rate between 0 and 1000000 and layout_pay_rate=round(layout_pay_rate,2)),
 add column layout_pay_qty integer check(layout_pay_qty between 0 and 100000),
 add column layout_pay_default boolean;
alter table public.products add constraint product_layout_rate_required
 check(layout_pay_rate is not null or (coalesce(layout_pay_qty,0)=0 and layout_pay_default is not true));
alter table public.orders add column layout_rate_snapshot numeric check(layout_rate_snapshot between 0 and 1000000 and layout_rate_snapshot=round(layout_rate_snapshot,2));

create function olivka_private.guard_layout_catalog()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is not null and not coalesce(olivka_private.payroll_is_owner(),false) then
    if tg_op='INSERT' then
      if new.layout_pay_rate is not null or new.layout_pay_qty is not null or new.layout_pay_default is not null then
        raise exception 'Тариф раскладки меняет только владелец' using errcode='42501';
      end if;
    elsif (new.layout_pay_rate,new.layout_pay_qty,new.layout_pay_default)
      is distinct from (old.layout_pay_rate,old.layout_pay_qty,old.layout_pay_default) then
      raise exception 'Тариф раскладки меняет только владелец' using errcode='42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function olivka_private.guard_layout_catalog() from public,anon,authenticated;
create trigger olivka_guard_layout_catalog before insert or update on public.products
  for each row execute function olivka_private.guard_layout_catalog();

create function olivka_private.apply_order_layout_catalog()
returns trigger language plpgsql security definer set search_path=''
as $$
declare rate numeric; qty integer; default_pay boolean;
begin
  select p.layout_pay_rate,p.layout_pay_qty,p.layout_pay_default into rate,qty,default_pay
  from public.products p where p.id=new.product_id;
  if tg_op='INSERT' then
    new.layout_rate_snapshot:=rate;
    if new.layout_qty is null then new.layout_qty:=coalesce(qty,0); end if;
    if auth.uid() is not null and not coalesce(olivka_private.payroll_is_owner(),false) then
      new.pay_layout:=coalesce(default_pay,false);
    else new.pay_layout:=coalesce(new.pay_layout,default_pay,false); end if;
  else
    new.layout_rate_snapshot:=old.layout_rate_snapshot;
    if new.layout_rate_snapshot is null and coalesce(old.layout_qty,0)>0 then
      -- A previous warehouse-independent layout entry used the former fixed 40 ₽.
      -- Keep the previous payout; don't use the now-edited product rate.
      if new.layout_qty is distinct from old.layout_qty or new.pay_layout is distinct from old.pay_layout then
        new.layout_rate_snapshot:=40;
      end if;
    elsif new.layout_rate_snapshot is null and coalesce(new.layout_qty,0)>0 then
      new.layout_rate_snapshot:=rate;
      new.pay_layout:=coalesce(new.pay_layout,default_pay,false);
    end if;
  end if;
  if coalesce(new.layout_qty,0)>0 and new.layout_rate_snapshot is null then
    if tg_op='INSERT' or coalesce(old.layout_qty,0)=0 then
      raise exception 'Сначала укажите ставку за раскладку в карточке товара.' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function olivka_private.apply_order_layout_catalog() from public,anon,authenticated;
create trigger az_olivka_apply_order_layout_catalog before insert or update on public.orders
 for each row execute function olivka_private.apply_order_layout_catalog();

create function public.olivka_catalog_layout_defaults()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where user_id=auth.uid() and role in ('owner','manager')) then
    raise exception 'Нет доступа' using errcode='42501';
  end if;
  select coalesce(jsonb_object_agg(id::text,jsonb_build_object(
    'rate',case when olivka_private.payroll_is_owner() then layout_pay_rate else null end,
    'configured',true,'qty',coalesce(layout_pay_qty,0),'pay',coalesce(layout_pay_default,false)
  )),'{}'::jsonb) into result from public.products where layout_pay_rate is not null;
  return result;
end;
$$;
revoke all on function public.olivka_catalog_layout_defaults() from public,anon,authenticated;
grant execute on function public.olivka_catalog_layout_defaults() to authenticated;

-- Patch only the reviewed layout expression in the already-installed ledger calculation.
do $change$
declare src text; old_expr text:='coalesce(o.layout_qty,0)*40 end;';
begin
  src:=pg_get_functiondef('olivka_private.payroll_sync_order(public.orders,boolean,boolean)'::regprocedure);
  if strpos(src,old_expr)=0 or (length(src)-length(replace(src,old_expr,'')))<>length(old_expr) then
    raise exception 'Расчёт зарплаты изменился. Установка остановлена.';
  end if;
  execute replace(src,old_expr,'coalesce(o.layout_qty,0)*coalesce(o.layout_rate_snapshot,40) end;');
end;
$change$;
notify pgrst,'reload schema';
commit;
