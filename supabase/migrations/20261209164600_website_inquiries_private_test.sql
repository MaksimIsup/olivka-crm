begin;
alter table public.website_inquiries add column consent_version text, add column consented_at timestamptz;
create or replace function public.olivka_submit_website_inquiry(payload text, proof text)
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
  if d->>'consent' is distinct from 'private-test-2026-12-09' or ct is null
     or ct !~* '^[a-z0-9][a-z0-9._+-]{0,90}@example[.]invalid$' then
    raise exception 'Private test accepts synthetic data only' using errcode='22023';
  end if;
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
  insert into public.website_inquiries(id,channel,section,customer_name,customer_contact,message,product_id,product_name,quantity,estimate,consent_version,consented_at)
    values (inquiry_id,src,sec,nm,ct,msg,item_id,item.name,qty,round(price*qty,2),d->>'consent',now())
    on conflict (id) do nothing;
  if found then
    insert into public.notifications(user_id,title,body)
      select user_id,'Новая заявка с сайта',case when src='calculator' then 'Из калькулятора' else 'Из формы связи' end
      from public.profiles where role in ('owner','manager');
  end if;
  return true;
end;
$$;
notify pgrst, 'reload schema';
commit;
