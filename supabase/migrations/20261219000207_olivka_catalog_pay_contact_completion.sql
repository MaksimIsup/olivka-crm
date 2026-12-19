-- Preserve the existing function attributes and reject concurrent changes.
do $migration$
declare def text;
begin
  select pg_get_functiondef('olivka_private.guard_manual_work_recipient()'::regprocedure) into def;
  if strpos(def,$before$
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
$before$)=0 then raise exception 'Changed function guard_manual_work_recipient'; end if;
  execute replace(def,$before$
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
$before$,$after$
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
      new.pay_fee is null
      or new.pay_design is null or new.pay_layout is null
      or (select count(*) from public.profiles p where p.role='manager')<>1
      or not exists(select 1 from public.profiles p where p.role='manager' and p.user_id=new.work_pay_recipient)
    ) then
      raise exception 'Не удалось определить единственного менеджера для начисления.' using errcode='23514';
    end if;
  end if;
  if new.work_pay_recipient is not null and new.pay_fee is null then
    raise exception 'Укажите, начислять ли оплату работы менеджера.' using errcode='23514';
  end if;
  if tg_op='UPDATE' and old.work_pay_recipient is not null and auth.uid() is not null
      and not coalesce(olivka_private.payroll_is_owner(),false)
      and (new.design_qty,new.extra_items) is distinct from (old.design_qty,old.extra_items) then
    raise exception 'Начисляемые работы в заказе владельца меняет только владелец.' using errcode='42501';
  end if;
  return new;
end;
$after$);
end $migration$;
alter table public.orders add column if not exists buyer_phone text;
alter table public.orders drop constraint olivka_orders_stage_v3_check,
 add constraint olivka_orders_stage_v4_check check(stage in ('new','approval','print','printing','fill','ship','completed','cancelled'));
create or replace function olivka_private.link_new_buyer()
returns trigger language plpgsql security invoker set search_path='' as $fn$
declare
  tel text:=nullif(btrim(new.buyer_phone),'');
  address text:=nullif(btrim(new.buyer_link),'');
  digits text;
  ids uuid[];
begin
  if new.contact_id is not null or nullif(btrim(new.buyer_name),'') is null then return new; end if;
  if address ~ '^\+?[0-9 ()-]+$' and length(regexp_replace(address,'[^0-9]','','g')) between 10 and 15 then
    tel:=coalesce(tel,address); address:=null;
  end if;
  digits:=regexp_replace(coalesce(tel,''),'[^0-9]','','g');
  if length(digits)=11 and left(digits,1)='8' then digits:='7'||substr(digits,2); end if;
  perform pg_advisory_xact_lock(6082440921::bigint);
  select array_agg(c.id) into ids from public.contacts c where
    (length(digits) between 10 and 15 and
     regexp_replace(regexp_replace(c.phone,'[^0-9]','','g'),'^8([0-9]{10})$','7\1')=digits)
    or (address is not null and regexp_replace(btrim(c.link),'^https?://|/+$','','gi')=regexp_replace(address,'^https?://|/+$','','gi'));
  if cardinality(ids)>1 then raise exception 'Найдено несколько контактов. Выберите клиента из базы.' using errcode='23514'; end if;
  if ids[1] is not null then
    new.contact_id:=ids[1];
    update public.contacts set phone=coalesce(nullif(btrim(phone),''),tel),link=coalesce(nullif(btrim(link),''),address)
      where id=new.contact_id and ((tel is not null and nullif(btrim(phone),'') is null) or (address is not null and nullif(btrim(link),'') is null));
  else
    insert into public.contacts(name,phone,link,segment) values (btrim(new.buyer_name),tel,address,'B2C') returning id into new.contact_id;
  end if;
  return new;
end $fn$;
revoke all on function olivka_private.link_new_buyer() from public,anon,authenticated;
create trigger olivka_link_new_buyer before insert on public.orders for each row execute function olivka_private.link_new_buyer();
notify pgrst,'reload schema';
do $catalog$
begin
  if (select count(*) from public.products where active and name in ('Питомцы','Авто'))<>2
   or (select count(distinct name) from public.products where active and name in ('Питомцы','Авто'))<>2
   or exists(select 1 from public.products where active and name in ('Питомцы','Авто') and layout_pay_rate is not null and layout_pay_rate<>40)
  then raise exception 'Проверьте карточки Питомцы и Авто'; end if;
  update public.products set layout_pay_rate=40,layout_pay_qty=0,layout_pay_default=false
   where active and name in ('Питомцы','Авто') and layout_pay_rate is null;
end $catalog$;