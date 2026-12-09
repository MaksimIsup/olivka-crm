begin;

alter table public.products
  add column website_section text
    constraint products_website_section_valid check (website_section in ('business', 'pets'));
comment on column public.products.website_section is 'NULL: hidden; business or pets explicitly approved for the storefront.';

create table olivka_private.website_catalog_access (
  singleton boolean primary key default true check (singleton),
  token_hash text not null check (token_hash ~ '^[a-f0-9]{64}$')
);
revoke all on table olivka_private.website_catalog_access from public, anon, authenticated;

create function olivka_private.website_catalog_request_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from olivka_private.website_catalog_access a
    where a.singleton and a.token_hash = pg_catalog.encode(
      pg_catalog.sha256(pg_catalog.convert_to(coalesce(
        nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb ->> 'x-olivka-catalog-token', ''
      ), 'UTF8')), 'hex')
  );
$$;
revoke all on function olivka_private.website_catalog_request_allowed() from public, anon, authenticated;
grant execute on function olivka_private.website_catalog_request_allowed() to anon;

create table public.website_catalog (
  product_id uuid primary key references public.products(id) on delete cascade,
  name text not null,
  section text not null check (section in ('business', 'pets')),
  sale_price numeric not null check (sale_price > 0),
  price_tiers jsonb not null default '[]'::jsonb
);
comment on table public.website_catalog is 'Storefront fields only. Read restricted to the website server token; not the CRM products table.';
alter table public.website_catalog enable row level security;
revoke all on table public.website_catalog from public, anon, authenticated;
grant select on table public.website_catalog to anon;
create policy website_catalog_server_read on public.website_catalog for select to anon
  using ((select olivka_private.website_catalog_request_allowed()));

create function olivka_private.website_catalog_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  safe_tiers jsonb;
begin
  if not new.active or new.website_section is null or new.sale_price is null or new.sale_price <= 0 then
    delete from public.website_catalog where product_id = new.id;
    return new;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('min', t.value -> 'min', 'price', t.value -> 'price') order by t.ordinality), '[]'::jsonb)
    into safe_tiers
    from jsonb_array_elements(
      case when jsonb_typeof(new.price_tiers) = 'array' then new.price_tiers else '[]'::jsonb end
    ) with ordinality as t(value, ordinality)
    where jsonb_typeof(t.value -> 'min') = 'number' and jsonb_typeof(t.value -> 'price') = 'number';

  insert into public.website_catalog (product_id, name, section, sale_price, price_tiers)
    values (new.id, new.name, new.website_section, new.sale_price, safe_tiers)
    on conflict (product_id) do update
    set name = excluded.name, section = excluded.section, sale_price = excluded.sale_price, price_tiers = excluded.price_tiers;
  return new;
end;
$$;
revoke all on function olivka_private.website_catalog_sync() from public, anon, authenticated;

create trigger olivka_website_catalog_sync
  after insert or update of name, active, website_section, sale_price, price_tiers on public.products
  for each row execute function olivka_private.website_catalog_sync();

with launch(name, section) as (values
  ('Питомцы','pets'), ('5х7','pets'), ('5х7 + А4','pets'),
  ('Штучные стикеры','business'), ('Пак из 1','business'), ('Пак из 2','business'),
  ('Пак из 3','business'), ('Пак из 4','business'), ('Пак из 5','business'),
  ('Пак из 6','business'), ('NFC-брелок','business'), ('7х12','business')
)
update public.products p
set website_section = launch.section
from launch where p.name = launch.name and p.active and p.sale_price > 0
  and (select count(*) from public.products dupe where dupe.name = p.name and dupe.active) = 1;

notify pgrst, 'reload schema';
commit;
