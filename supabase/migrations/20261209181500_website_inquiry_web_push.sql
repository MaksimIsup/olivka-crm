begin;
create extension if not exists pg_net with schema extensions;
revoke usage on schema net from public, anon, authenticated;
revoke execute on all functions in schema net from public, anon, authenticated;

create table olivka_private.crm_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_secret text not null,
  updated_at timestamptz not null default now()
);
create index crm_push_devices_user on olivka_private.crm_push_devices(user_id);
alter table olivka_private.crm_push_devices enable row level security;
revoke all on olivka_private.crm_push_devices from public, anon, authenticated, service_role;
create table olivka_private.crm_push_claims (
  notification_id uuid primary key references public.notifications(id) on delete cascade
);
alter table olivka_private.crm_push_claims enable row level security;
revoke all on olivka_private.crm_push_claims from public, anon, authenticated, service_role;

create function olivka_private.crm_push_team()
returns uuid language plpgsql stable set search_path='' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null or not coalesce(public.current_role_name() in ('owner','manager'),false) then
    raise exception 'Нет доступа к уведомлениям' using errcode='42501';
  end if;
  return uid;
end
$$;
revoke all on function olivka_private.crm_push_team() from public,anon,authenticated;

create function public.olivka_push_state(p_endpoint text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=olivka_private.crm_push_team(); vpub text;
begin
  select decrypted_secret into vpub from vault.decrypted_secrets where name='olivka_crm_push_public_v1';
  return jsonb_build_object('public_key',vpub,'enabled',
    exists(select 1 from olivka_private.crm_push_devices where user_id=uid and endpoint=p_endpoint));
end
$$;
create function public.olivka_push_subscribe(p_endpoint text,p_p256dh text,p_auth text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=olivka_private.crm_push_team();
begin
  if p_endpoint is null or length(p_endpoint) not between 20 and 1500
    or p_endpoint !~ '^https://([a-z0-9-]+[.])*push[.]apple[.]com/[^[:space:]]+$'
       and p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com)/[^[:space:]]+$'
    or left(p_endpoint,8)<>'https://' or p_p256dh is null or p_p256dh !~ '^B[A-Za-z0-9_-]{86}$'
    or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Неподдерживаемая подписка' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('olivka_push:'||uid::text,0));
  if not exists(select 1 from olivka_private.crm_push_devices where user_id=uid and endpoint=p_endpoint)
     and (select count(*) from olivka_private.crm_push_devices where user_id=uid)>=12 then
    raise exception 'Слишком много устройств' using errcode='22023';
  end if;
  insert into olivka_private.crm_push_devices(user_id,endpoint,p256dh,auth_secret)
    values(uid,p_endpoint,p_p256dh,p_auth)
    on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,updated_at=now();
  return true;
end
$$;
create function public.olivka_push_unsubscribe(p_endpoint text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=olivka_private.crm_push_team();
begin
  delete from olivka_private.crm_push_devices where user_id=uid and endpoint=p_endpoint;
  return found;
end
$$;
create function public.olivka_push_test(p_endpoint text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=olivka_private.crm_push_team(); token text;
begin
  select id::text into token from olivka_private.crm_push_devices where user_id=uid and endpoint=p_endpoint;
  if token is null then raise exception 'Сначала включите пуши на этом устройстве' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended('olivka_push_test:'||uid::text,0));
  if exists(select 1 from public.notifications where user_id=uid and title='Проверка пушей CRM' and created_at>now()-interval '45 seconds')
  then raise exception 'Подождите 45 секунд перед повторной проверкой' using errcode='22023';end if;
  -- The target id is a device identifier, not a customer contact.
  insert into public.notifications(user_id,title,body,read)
  values(uid,'Проверка пушей CRM',token,true);
  return true;
end
$$;

revoke all on function public.olivka_push_state(text),public.olivka_push_subscribe(text,text,text),
 public.olivka_push_unsubscribe(text),public.olivka_push_test(text) from public,anon,authenticated;
grant execute on function public.olivka_push_state(text),public.olivka_push_subscribe(text,text,text),
 public.olivka_push_unsubscribe(text),public.olivka_push_test(text) to authenticated;

create function olivka_private.crm_push_enqueue()
returns trigger language plpgsql security definer set search_path='' as $$
declare secret_key text; target_url text; signature text;
begin
  if new.title not in ('Новая заявка с сайта','Проверка пушей CRM')
     or not exists(select 1 from olivka_private.crm_push_devices where user_id=new.user_id) then return new;end if;
  select decrypted_secret into secret_key from vault.decrypted_secrets where name='olivka_crm_push_dispatch_hmac_v1';
  select decrypted_secret into target_url from vault.decrypted_secrets where name='olivka_crm_push_dispatch_url_v1';
  if secret_key is null or target_url is null then return new;end if;
  signature:=encode(extensions.hmac(convert_to('crm-push:'||new.id::text,'UTF8'),decode(secret_key,'hex'),'sha256'),'hex');
  perform net.http_post(url:=target_url,headers:=jsonb_build_object('Content-Type','application/json','X-Olivka-Proof',signature),
    body:=jsonb_build_object('id',new.id),timeout_milliseconds:=12000);
  return new;
exception when others then
  raise warning 'Could not enqueue CRM push (SQLSTATE %)',sqlstate;
  return new;
end
$$;
revoke all on function olivka_private.crm_push_enqueue() from public,anon,authenticated;
create trigger olivka_crm_push_notify after insert on public.notifications
for each row execute function olivka_private.crm_push_enqueue();

create function public.olivka_push_claim(p_id uuid,p_proof text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare secret_key text; expected text; job public.notifications%rowtype; subscriptions jsonb;
declare vpub text; vpriv text;
begin
  if p_id is null or p_proof is null or p_proof !~ '^[a-f0-9]{64}$' then return null;end if;
  select decrypted_secret into secret_key from vault.decrypted_secrets where name='olivka_crm_push_dispatch_hmac_v1';
  if secret_key is null then return null;end if;
  expected:=encode(extensions.hmac(convert_to('crm-push:'||p_id::text,'UTF8'),decode(secret_key,'hex'),'sha256'),'hex');
  -- Compare a second keyed digest rather than cursor-facing signature prefixes.
  if extensions.digest(p_proof||secret_key,'sha256')<>extensions.digest(expected||secret_key,'sha256') then return null;end if;
  select * into job from public.notifications n where n.id=p_id and n.created_at>now()-interval '5 minutes'
    and n.title in ('Новая заявка с сайта','Проверка пушей CRM')
    and exists(select 1 from public.profiles p where p.user_id=n.user_id and p.role in ('owner','manager'));
  if not found then return null;end if;
  select jsonb_agg(jsonb_build_object('id',d.id,'endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_secret)))
    into subscriptions from olivka_private.crm_push_devices d where d.user_id=job.user_id
      and (job.title<>'Проверка пушей CRM' or job.body=d.id::text);
  if subscriptions is null then return jsonb_build_object('subscriptions','[]'::jsonb);end if;
  select decrypted_secret into vpub from vault.decrypted_secrets where name='olivka_crm_push_public_v1';
  select decrypted_secret into vpriv from vault.decrypted_secrets where name='olivka_crm_push_private_v1';
  if vpub is null or vpriv is null then return null;end if;
  insert into olivka_private.crm_push_claims values(p_id) on conflict do nothing;
  if not found then return jsonb_build_object('subscriptions','[]'::jsonb);end if;
  return jsonb_build_object('public_key',vpub,'private_key',vpriv,'test',job.title='Проверка пушей CRM','subscriptions',subscriptions);
end
$$;
create function public.olivka_push_remove_expired(p_id uuid,p_endpoint text)
returns void language sql security definer set search_path='' as $$
  delete from olivka_private.crm_push_devices where id=p_id and endpoint=p_endpoint;
$$;
revoke all on function public.olivka_push_claim(uuid,text),public.olivka_push_remove_expired(uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function public.olivka_push_claim(uuid,text),public.olivka_push_remove_expired(uuid,text) to service_role;
notify pgrst, 'reload schema';
commit;
