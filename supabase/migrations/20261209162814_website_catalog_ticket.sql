begin;
create function olivka_private.website_catalog_ticket_allowed(section text)
returns boolean language sql stable security definer set search_path = '' as $$
  with header as (
    select string_to_array(coalesce(nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-client-info',''),':') as parts
  ), parsed as (
    select parts[1] as prefix, parts[2] as expiry_text,
      case when parts[2] ~ '^[0-9]{10}$' then parts[2]::bigint end as expiry,
      parts[3] as signature
    from header where cardinality(parts)=3
  )
  select exists (
    select 1 from parsed p cross join olivka_private.website_catalog_access a
    where p.prefix='olivka-site' and a.singleton and section in ('business','pets')
      and p.expiry between extract(epoch from now())::bigint and extract(epoch from now())::bigint+120
      and p.signature ~ '^[a-f0-9]{64}$'
      and p.signature=encode(extensions.hmac(convert_to('website-catalog-v1:'||section||':'||p.expiry_text,'UTF8'),decode(a.token_hash,'hex'),'sha256'),'hex')
  );
$$;
revoke all on function olivka_private.website_catalog_ticket_allowed(text) from public, anon, authenticated;
grant execute on function olivka_private.website_catalog_ticket_allowed(text) to anon;
alter policy website_catalog_server_read on public.website_catalog
  using ((select olivka_private.website_catalog_request_allowed()) or olivka_private.website_catalog_ticket_allowed(section));
notify pgrst, 'reload schema';
commit;
