-- End-to-end encryption key directory and to-device mailbox (Matrix client-server subset).
-- Only public keys, signatures and ciphertext live here; private keys never leave the device.
create table if not exists public.e2ee_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 4 and 64),
  device_keys jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, device_id)
);
create index if not exists e2ee_devices_updated_idx on public.e2ee_devices (updated_at);

create table if not exists public.e2ee_one_time_keys (
  user_id uuid not null,
  device_id text not null,
  key_id text not null,
  algorithm text not null,
  key jsonb not null,
  fallback boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, device_id, key_id),
  foreign key (user_id, device_id) references public.e2ee_devices(user_id, device_id) on delete cascade
);

create table if not exists public.e2ee_to_device (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  device_id text not null,
  sender_id uuid not null,
  event_type text not null,
  content jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists e2ee_to_device_inbox_idx on public.e2ee_to_device (user_id, device_id, id);

alter table public.e2ee_devices enable row level security;
alter table public.e2ee_one_time_keys enable row level security;
alter table public.e2ee_to_device enable row level security;

-- Atomically hands out one key per device: a one-time key if any are left, otherwise the fallback key.
create or replace function public.e2ee_claim_key(p_user uuid, p_device text, p_algorithm text)
returns table (key_id text, key jsonb) language plpgsql security definer set search_path = public as $$
begin
  return query
  delete from e2ee_one_time_keys k
   where (k.user_id, k.device_id, k.key_id) in (
     select o.user_id, o.device_id, o.key_id from e2ee_one_time_keys o
      where o.user_id = p_user and o.device_id = p_device and o.algorithm = p_algorithm and not o.fallback
      order by o.created_at limit 1 for update skip locked)
  returning k.key_id, k.key;
  if not found then
    return query select f.key_id, f.key from e2ee_one_time_keys f
      where f.user_id = p_user and f.device_id = p_device and f.algorithm = p_algorithm and f.fallback
      order by f.created_at desc limit 1;
  end if;
end $$;
revoke all on function public.e2ee_claim_key(uuid, text, text) from public, anon, authenticated;

-- Undelivered to-device messages expire after 30 days.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'e2ee-to-device-expiry';
  perform cron.schedule('e2ee-to-device-expiry', '41 3 * * *', $$delete from public.e2ee_to_device where created_at < now() - interval '30 days'$$);
exception when others then
  raise notice 'pg_cron unavailable (%); undelivered to-device rows are not pruned', sqlerrm;
end $do$;
