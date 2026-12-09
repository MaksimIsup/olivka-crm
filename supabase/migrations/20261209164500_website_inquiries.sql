begin;

create table public.website_inquiries (
  id uuid primary key,
  created_at timestamptz not null default now(),
  channel text not null check (channel in ('calculator','contact')),
  section text not null check (section in ('home','business','pets')),
  customer_name text not null check (length(customer_name) between 1 and 100),
  customer_contact text not null check (length(customer_contact) between 3 and 140),
  message text not null check (length(message) <= 1000),
  product_id uuid,
  product_name text,
  quantity integer check (quantity between 1 and 999999),
  estimate numeric,
  status text not null default 'new' check (status in ('new','working','closed','converted'))
);
create index website_inquiries_status_created on public.website_inquiries(status,created_at desc);
create index website_inquiries_created on public.website_inquiries(created_at desc);
alter table public.website_inquiries enable row level security;
revoke all on public.website_inquiries from public, anon, authenticated;
grant select on public.website_inquiries to authenticated;
create policy website_inquiries_team_read on public.website_inquiries for select to authenticated
  using ((select public.current_role_name()) in ('owner','manager'));

create function public.olivka_update_inquiry(inquiry_id uuid, next_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.current_role_name() in ('owner','manager'), false) then
    raise exception 'Нет доступа' using errcode='42501';
  end if;
  if next_status is null or next_status not in ('new','working','closed') then
    raise exception 'Недопустимый статус' using errcode='22023';
  end if;
  update public.website_inquiries set status=next_status
    where id=inquiry_id and status<>'converted';
  return found;
end;
$$;
revoke all on function public.olivka_update_inquiry(uuid,text) from public, anon, authenticated;
grant execute on function public.olivka_update_inquiry(uuid,text) to authenticated;

alter table public.orders add column website_inquiry_id uuid unique references public.website_inquiries(id);
create function olivka_private.link_order_to_website_inquiry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' then
    if new.website_inquiry_id is distinct from old.website_inquiry_id then
      raise exception 'Нельзя менять связь заказа с заявкой' using errcode='22023';
    end if;
    return new;
  end if;
  if new.website_inquiry_id is not null then
    update public.website_inquiries set status='converted'
      where id=new.website_inquiry_id and status in ('new','working');
    if not found then
      raise exception 'Заявка уже оформлена или закрыта. Откройте раздел «Заявки».' using errcode='22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function olivka_private.link_order_to_website_inquiry() from public, anon, authenticated;
create trigger zz_olivka_link_website_inquiry after insert or update of website_inquiry_id on public.orders
  for each row execute function olivka_private.link_order_to_website_inquiry();

create function public.olivka_submit_website_inquiry(payload text, proof text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  parts text[];
  expected text;
  d jsonb;
  inquiry_id uuid;
  sec text;
  src text;
  nm text;
  ct text;
  msg text;
  item_id uuid;
  qty integer;
  price numeric;
  item public.website_catalog%rowtype;
begin
  if payload is null or octet_length(payload)>6000 or proof is null or length(proof)>100 then
    raise exception 'Invalid request' using errcode='22023';
  end if;
  parts := string_to_array(proof,':');
  if cardinality(parts)<>3 or parts[1]<>'olivka-inquiry' or parts[2]!~'^[0-9]{10}$' or parts[3]!~'^[a-f0-9]{64}$' then
    raise exception 'Invalid proof' using errcode='42501';
  end if;
  if parts[2]::bigint not between floor(extract(epoch from now()))::bigint and floor(extract(epoch from now()))::bigint+90 then
    raise exception 'Expired proof' using errcode='42501';
  end if;
  select encode(extensions.hmac(convert_to('olivka-inquiry-v1:'||parts[2]||':'||encode(extensions.digest(convert_to(payload,'UTF8'),'sha256'),'hex'),'UTF8'),decode(a.token_hash,'hex'),'sha256'),'hex')
    into expected from olivka_private.website_catalog_access a where a.singleton;
  if expected is null or expected<>parts[3] then
    raise exception 'Invalid proof' using errcode='42501';
  end if;

  d := payload::jsonb;
  inquiry_id := (d->>'id')::uuid;
  sec := d->>'section';
  src := d->>'channel';
  nm := btrim(d->>'name');
  ct := btrim(d->>'contact');
  msg := btrim(coalesce(d->>'message',''));
  if inquiry_id is null or sec is null or src is null or nm is null or ct is null then
    raise exception 'Missing fields' using errcode='22023';
  end if;
  if src='calculator' then
    item_id := (d->>'product_id')::uuid;
    qty := (d->>'quantity')::integer;
    if item_id is null or qty is null or qty not between 1 and 999999 then
      raise exception 'Invalid calculation' using errcode='22023';
    end if;
    select * into item from public.website_catalog where product_id=item_id and section=sec;
    if not found then
      raise exception 'Catalog changed' using errcode='22023';
    end if;
    select (step->>'price')::numeric into price
      from jsonb_array_elements(item.price_tiers) step
      where (step->>'min')::int<=qty order by (step->>'min')::int desc limit 1;
    if price is null then
      if jsonb_array_length(item.price_tiers)>0 then
        raise exception 'Quantity below minimum' using errcode='22023';
      end if;
      price := item.sale_price;
    end if;
    if price is null or price<=0 then
      raise exception 'No price' using errcode='22023';
    end if;
  elsif src='contact' and msg='' then
    raise exception 'Missing message' using errcode='22023';
  end if;
  insert into public.website_inquiries(id,channel,section,customer_name,customer_contact,message,product_id,product_name,quantity,estimate)
    values (inquiry_id,src,sec,nm,ct,msg,item_id,item.name,qty,price*qty)
    on conflict (id) do nothing;
  if found then
    insert into public.notifications(user_id,title,body)
      select user_id,'Новая заявка с сайта',case when src='calculator' then 'Из калькулятора' else 'Из формы связи' end
      from public.profiles where role in ('owner','manager');
  end if;
  return true;
end;
$$;
revoke all on function public.olivka_submit_website_inquiry(text,text) from public, anon, authenticated;
grant execute on function public.olivka_submit_website_inquiry(text,text) to anon;
notify pgrst, 'reload schema';
commit;
