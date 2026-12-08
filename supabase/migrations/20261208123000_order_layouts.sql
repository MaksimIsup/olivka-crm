begin;

-- Private bucket: order IDs, never reusable display numbers.
insert into storage.buckets (id, name, public, file_size_limit)
values ('order-layouts', 'order-layouts', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

-- Match the existing order RLS. No service credentials in the browser.
-- Use text comparison to avoid casting malformed object paths to UUID.
drop policy if exists olivka_layouts_read on storage.objects;
create policy olivka_layouts_read on storage.objects for select to authenticated
using (bucket_id = 'order-layouts' and
  exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role in ('owner','manager')) and
  exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1]));

drop policy if exists olivka_layouts_insert on storage.objects;
create policy olivka_layouts_insert on storage.objects for insert to authenticated
with check (bucket_id = 'order-layouts' and
  array_length(storage.foldername(name),1) = 1 and
  exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role in ('owner','manager')) and
  exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1]));

drop policy if exists olivka_layouts_delete on storage.objects;
create policy olivka_layouts_delete on storage.objects for delete to authenticated
using (bucket_id = 'order-layouts' and
  exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role = 'owner') and
  exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1]));

-- Restrictive guards ensure broader pre-existing storage policies cannot
-- grant extra access to this bucket. Other buckets are unaffected.
drop policy if exists olivka_layouts_read_guard on storage.objects;
create policy olivka_layouts_read_guard on storage.objects as restrictive for select to authenticated
using (bucket_id <> 'order-layouts' or (
  exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role in ('owner','manager')) and
  exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1])));
drop policy if exists olivka_layouts_insert_guard on storage.objects;
create policy olivka_layouts_insert_guard on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'order-layouts' or (
  array_length(storage.foldername(name),1) = 1 and
  exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role in ('owner','manager')) and
  exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1])));
drop policy if exists olivka_layouts_delete_guard on storage.objects;
create policy olivka_layouts_delete_guard on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'order-layouts' or (
  exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role = 'owner') and
  exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1])));
drop policy if exists olivka_layouts_update_guard on storage.objects;
create policy olivka_layouts_update_guard on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'order-layouts') with check (bucket_id <> 'order-layouts');
drop policy if exists olivka_layouts_anon_guard on storage.objects;
create policy olivka_layouts_anon_guard on storage.objects as restrictive for all to anon
using (bucket_id <> 'order-layouts') with check (bucket_id <> 'order-layouts');

commit;
