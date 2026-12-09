-- Add approval and revisions to the production workflow.
-- Preserve the existing 'print' key (displayed as 'Разложен') and all order rows.
begin;

do $migration$
declare
  stage_type oid;
  stage_att smallint;
  type_kind "char";
  type_schema text;
  type_name text;
  item record;
begin
  select a.atttypid, a.attnum, t.typtype, n.nspname, t.typname
    into stage_type, stage_att, type_kind, type_schema, type_name
  from pg_attribute a
  join pg_type t on t.oid = a.atttypid
  join pg_namespace n on n.oid = t.typnamespace
  where a.attrelid = 'public.orders'::regclass and a.attname = 'stage'
    and not a.attisdropped;
  if stage_type is null then
    raise exception 'public.orders.stage not found';
  end if;
  if type_kind = 'e' then
    execute format('alter type %I.%I add value if not exists %L', type_schema, type_name, 'approval');
    execute format('alter type %I.%I add value if not exists %L', type_schema, type_name, 'revisions');
  elsif stage_type not in ('text'::regtype, 'varchar'::regtype, 'bpchar'::regtype) then
    raise exception 'Unsupported order stage type: %', stage_type::regtype;
  end if;
  -- Replace only checks that enumerate the old stage values, not other order checks.
  for item in
    select conname, pg_get_constraintdef(oid) as definition
    from pg_constraint
    where conrelid = 'public.orders'::regclass and contype = 'c'
      and conkey = array[stage_att]::smallint[]
  loop
    if item.definition like '%''new''%' and item.definition like '%''layout''%'
       and item.definition like '%''print''%' and item.definition like '%''ship''%' then
      execute format('alter table public.orders drop constraint %I', item.conname);
    end if;
  end loop;
  if not exists (select 1 from pg_constraint where conrelid='public.orders'::regclass
    and conname='olivka_orders_stage_v2_check') then
    alter table public.orders add constraint olivka_orders_stage_v2_check
      check (stage::text in ('new','layout','approval','revisions','print','fill','ship','cancelled'));
  end if;
end
$migration$;

commit;

-- Verify allowed values / checks. No order records were rewritten.
select stage::text as stage, count(*) as orders from public.orders group by stage order by stage::text;
