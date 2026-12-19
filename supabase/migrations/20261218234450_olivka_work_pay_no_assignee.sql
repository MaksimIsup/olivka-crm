begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Separate manual work pay from order ownership without altering past rows.
alter table public.orders add column work_pay_recipient uuid;

create function olivka_private.guard_manual_work_recipient()
returns trigger language plpgsql security definer set search_path=''
as $$
declare target_changed boolean;
begin
  if tg_op='INSERT' then
    target_changed:=new.work_pay_recipient is not null;
  else
    target_changed:=new.work_pay_recipient is distinct from old.work_pay_recipient;
  end if;
  if target_changed then
    if not coalesce(olivka_private.payroll_is_owner(),false) then
      raise exception 'Получателя начислений задаёт только владелец' using errcode='42501';
    end if;
    if new.work_pay_recipient is not null and (
      new.pay_fee is distinct from false
      or new.pay_design is null or new.pay_layout is null
      or (select count(*) from public.profiles p where p.role='manager')<>1
      or not exists(select 1 from public.profiles p where p.role='manager' and p.user_id=new.work_pay_recipient)
    ) then
      raise exception 'Не удалось определить единственного менеджера для начисления.' using errcode='23514';
    end if;
  end if;
  if new.work_pay_recipient is not null and new.pay_fee is distinct from false then
    raise exception 'При ручном начислении оплачиваются только дизайн и раскладка.' using errcode='23514';
  end if;
  if tg_op='UPDATE' and old.work_pay_recipient is not null and auth.uid() is not null
      and not coalesce(olivka_private.payroll_is_owner(),false)
      and (new.design_qty,new.extra_items) is distinct from (old.design_qty,old.extra_items) then
    raise exception 'Начисляемые работы в заказе владельца меняет только владелец.' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function olivka_private.guard_manual_work_recipient() from public,anon,authenticated;
create trigger ad_olivka_guard_manual_work_recipient before insert or update on public.orders
  for each row execute function olivka_private.guard_manual_work_recipient();

-- Update only the targeted expressions of the existing validated procedures.
do $change$
declare src text; old_expr text; new_expr text; i integer;
  edits text[][]:=array[
    array['p.user_id=o.manager_id and p.role=''manager''','p.user_id=coalesce(o.work_pay_recipient,o.manager_id) and p.role=''manager'''],
    array['recipient:=o.manager_id;','recipient:=coalesce(o.work_pay_recipient,o.manager_id);'],
    array['extras:=olivka_private.sync_extra_payroll(o,removing,recipient is not null);','if recipient is not null then o.manager_id:=recipient; end if;
  extras:=olivka_private.sync_extra_payroll(o,removing,recipient is not null);']
  ];
begin
  src:=pg_get_functiondef('olivka_private.payroll_sync_order(public.orders,boolean,boolean)'::regprocedure);
  for i in 1..array_length(edits,1) loop
    old_expr:=edits[i][1]; new_expr:=edits[i][2];
    if length(src)-length(replace(src,old_expr,''))<>length(old_expr) then
      raise exception 'Расчёт зарплаты изменился. Установка остановлена.';
    end if;
    src:=replace(src,old_expr,new_expr);
  end loop;
  execute src;
  src:=pg_get_functiondef('olivka_private.apply_order_layout_catalog()'::regprocedure);
  old_expr:='new.pay_layout:=coalesce(default_pay,false);';
  if length(src)-length(replace(src,old_expr,''))<>length(old_expr) then
    raise exception 'Настройки раскладки изменились. Установка остановлена.';
  end if;
  execute replace(src,old_expr,'new.pay_layout:=rate is not null;');
end;
$change$;

notify pgrst,'reload schema';
commit;
