begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
create schema olivka_stock_private;
revoke all on schema olivka_stock_private from public,anon,authenticated;
grant usage on schema olivka_stock_private to authenticated;

create table public.stock_materials(
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  unit text not null check (unit in ('г','кг','мл','л','шт.','м','м²')),
  balance numeric(15,3) not null default 0 check (balance>=0),
  created_at timestamptz not null default statement_timestamp()
);
create unique index stock_material_name_unit on public.stock_materials(lower(name),unit);
create table public.stock_movements(
  id uuid primary key,
  material_id uuid not null references public.stock_materials(id),
  delta numeric(15,3) not null check(delta<>0),
  balance_after numeric(15,3) not null check(balance_after>=0),
  reason text not null check (char_length(reason)<=240),
  recorded_by uuid not null,
  recorded_at timestamptz not null default statement_timestamp()
);
create index stock_movements_history on public.stock_movements(recorded_at desc,id);
alter table public.stock_materials enable row level security;
alter table public.stock_movements enable row level security;
revoke all on public.stock_materials,public.stock_movements from public,anon,authenticated;
grant select on public.stock_materials,public.stock_movements to authenticated;

create function olivka_stock_private.is_owner()
returns boolean language sql stable security definer set search_path=''
as $$ select auth.uid() is not null and coalesce(olivka_private.payroll_is_owner(),false); $$;
revoke all on function olivka_stock_private.is_owner() from public,anon,authenticated;
grant execute on function olivka_stock_private.is_owner() to authenticated;
create policy stock_materials_owner_read on public.stock_materials for select to authenticated using ((select olivka_stock_private.is_owner()));
create policy stock_movements_owner_read on public.stock_movements for select to authenticated using ((select olivka_stock_private.is_owner()));

create function olivka_stock_private.add_material(p_id uuid,p_name text,p_unit text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare n text := btrim(coalesce(p_name,''));
begin
  if not olivka_stock_private.is_owner() then raise exception 'Склад доступен только владельцу' using errcode='42501'; end if;
  if p_id is null or char_length(n) not between 1 and 100 or
     p_unit is null or p_unit not in ('г','кг','мл','л','шт.','м','м²') then
    raise exception 'Укажите название материала и единицу измерения' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('stock-material:'||p_id::text,0));
  if exists(select from public.stock_materials where id=p_id and name=n and unit=p_unit) then return p_id; end if;
  if exists(select from public.stock_materials where id=p_id) then raise exception 'Состав записи изменился. Откройте форму заново.'; end if;
  begin
    insert into public.stock_materials(id,name,unit) values(p_id,n,p_unit);
  exception when unique_violation then
    raise exception 'Такой материал с этой единицей уже есть' using errcode='23505';
  end;
  return p_id;
end;
$$;
create function olivka_stock_private.record_movement(p_id uuid,p_material uuid,p_delta numeric,p_reason text)
returns numeric language plpgsql security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
  n text := btrim(coalesce(p_reason,''));
  stock public.stock_materials%rowtype;
  prev public.stock_movements%rowtype;
  next_balance numeric;
begin
  if not olivka_stock_private.is_owner() then raise exception 'Склад доступен только владельцу' using errcode='42501'; end if;
  if p_id is null or p_material is null or p_delta is null or p_delta=0 or
     p_delta::text in ('NaN','Infinity','-Infinity') or abs(p_delta)>1000000000 or scale(p_delta)>3 or
     char_length(n)>240 then raise exception 'Проверьте количество: допустимо до трёх знаков после запятой' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('stock-movement:'||p_id::text,0));
  select * into prev from public.stock_movements where id=p_id;
  if found then
    if prev.material_id=p_material and prev.delta=p_delta and prev.reason=n and prev.recorded_by=actor then return prev.balance_after; end if;
    raise exception 'Состав операции изменился. Откройте форму заново.' using errcode='22023';
  end if;
  select * into stock from public.stock_materials where id=p_material for update;
  if not found then raise exception 'Материал не найден. Обновите склад.' using errcode='22023'; end if;
  if stock.unit='шт.' and trunc(p_delta)<>p_delta then raise exception 'Штуки учитываются целыми числами'; end if;
  next_balance := stock.balance+p_delta;
  if next_balance<0 then raise exception 'Не хватает остатка. Доступно: % %',trim_scale(stock.balance),stock.unit using errcode='23514'; end if;
  if next_balance>1000000000 then raise exception 'Остаток превышает допустимый предел'; end if;
  insert into public.stock_movements(id,material_id,delta,balance_after,reason,recorded_by)
    values(p_id,p_material,p_delta,next_balance,n,actor);
  update public.stock_materials set balance=next_balance where id=p_material;
  return next_balance;
end;
$$;
revoke all on function olivka_stock_private.add_material(uuid,text,text),
  olivka_stock_private.record_movement(uuid,uuid,numeric,text) from public,anon,authenticated;
grant execute on function olivka_stock_private.add_material(uuid,text,text),
  olivka_stock_private.record_movement(uuid,uuid,numeric,text) to authenticated;
create function public.olivka_stock_material_add(p_id uuid,p_name text,p_unit text) returns uuid
language sql security invoker set search_path='' as $$ select olivka_stock_private.add_material(p_id,p_name,p_unit); $$;
create function public.olivka_stock_movement_record(p_id uuid,p_material uuid,p_delta numeric,p_reason text default '') returns numeric
language sql security invoker set search_path='' as $$ select olivka_stock_private.record_movement(p_id,p_material,p_delta,p_reason); $$;
revoke all on function public.olivka_stock_material_add(uuid,text,text),
  public.olivka_stock_movement_record(uuid,uuid,numeric,text) from public,anon,authenticated;
grant execute on function public.olivka_stock_material_add(uuid,text,text),
  public.olivka_stock_movement_record(uuid,uuid,numeric,text) to authenticated;
commit;
