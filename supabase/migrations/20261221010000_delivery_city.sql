begin;
set local lock_timeout = '3s';
alter table public.orders add column delivery_city text
  check (delivery_city is null or (char_length(delivery_city) between 1 and 120
    and delivery_city ~ '[^[:space:]]' and delivery_city !~ '[[:cntrl:]]'));
-- Preserve existing policies and mirror column privileges for authenticated staff.
do $$
declare p text;
begin
  foreach p in array array['SELECT','INSERT','UPDATE'] loop
    if has_column_privilege('authenticated','public.orders','buyer_name',p)
       and not has_column_privilege('authenticated','public.orders','delivery_city',p) then
      execute format('grant %s (delivery_city) on public.orders to authenticated',p);
    end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
