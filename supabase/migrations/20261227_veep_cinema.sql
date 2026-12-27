-- Veep Movies & Films / Music Videos: catalogue, free/paid/subscription access, auto-free dates,
-- wallet unlocks with escrowed creator earnings, copyright review and claims, playback analytics.
create extension if not exists pg_trgm;

alter type wallet_transaction_ledger_type add value if not exists 'MEDIA_PURCHASE';
alter type wallet_transaction_ledger_type add value if not exists 'MEDIA_SUBSCRIPTION';
alter type wallet_transaction_ledger_type add value if not exists 'MEDIA_SALE';

insert into storage.buckets (id, name, public, file_size_limit)
values ('cinema', 'cinema', false, 5368709120)
on conflict (id) do nothing;

insert into platform_configurations (config_key, config_values)
values ('cinema_settings', jsonb_build_object(
  'subscription_price_pew', 500, 'movie_base_price_pew', 200, 'music_base_price_pew', 50,
  'margin_min_pct', 0, 'margin_max_pct', 100, 'creator_share_pct', 70, 'escrow_days', 7,
  'auto_free_min_months', 6, 'auto_free_max_months', 120, 'ads_on_free', true))
on conflict (config_key) do nothing;

create table if not exists media_titles (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('movie', 'music')),
  title text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 4000),
  credits text check (char_length(credits) <= 300),
  genres text[] not null default '{}',
  language text,
  country text,
  age_rating text not null default 'all' check (age_rating in ('all', '13', '16', '18')),
  duration_s integer,
  video_path text not null,
  poster_url text,
  content_hash text,
  file_size bigint,
  access text not null default 'free' check (access in ('free', 'subscription', 'paid')),
  margin_pct numeric not null default 0,
  price_pew numeric not null default 0 check (price_pew >= 0),
  auto_free_at timestamptz,
  rights jsonb not null default '{}'::jsonb,
  status text not null default 'pending_review' check (status in ('pending_review', 'published', 'rejected', 'taken_down')),
  review_note text,
  reviewed_by uuid,
  plays integer not null default 0,
  completes integer not null default 0,
  likes integer not null default 0,
  shares integer not null default 0,
  unlocks integer not null default 0,
  watch_seconds bigint not null default 0,
  revenue_pew numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists media_titles_feed_idx on media_titles (kind, status, published_at desc);
create index if not exists media_titles_creator_idx on media_titles (creator_id, created_at desc);
create unique index if not exists media_titles_hash_idx on media_titles (content_hash) where content_hash is not null and status <> 'rejected';
create index if not exists media_titles_title_trgm_idx on media_titles using gin (title gin_trgm_ops);
create index if not exists media_titles_credits_trgm_idx on media_titles using gin (credits gin_trgm_ops);
create index if not exists media_titles_genres_idx on media_titles using gin (genres);

create table if not exists media_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  title_id uuid not null references media_titles(id) on delete cascade,
  amount numeric not null,
  created_at timestamptz not null default now(),
  primary key (user_id, title_id)
);

create table if not exists media_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create table if not exists media_earnings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null,
  title_id uuid not null references media_titles(id) on delete cascade,
  buyer_id uuid,
  gross numeric not null,
  amount numeric not null,
  status text not null default 'held' check (status in ('held', 'released', 'forfeited')),
  release_at timestamptz not null,
  released_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists media_earnings_release_idx on media_earnings (status, release_at);

create table if not exists media_claims (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references media_titles(id) on delete cascade,
  claimant_id uuid not null,
  reason text not null check (char_length(reason) between 10 and 2000),
  evidence_url text,
  status text not null default 'open' check (status in ('open', 'upheld', 'dismissed')),
  resolved_by uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists media_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  title_id uuid not null references media_titles(id) on delete cascade,
  position_s integer not null default 0,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id)
);

create table if not exists media_events (
  id bigint generated always as identity primary key,
  title_id uuid not null references media_titles(id) on delete cascade,
  user_id uuid,
  event text not null check (event in ('play', 'progress', 'complete', 'like', 'share')),
  seconds integer not null default 0,
  country text,
  device text,
  created_at timestamptz not null default now()
);
create index if not exists media_events_title_idx on media_events (title_id, created_at desc);

alter table media_titles enable row level security;
alter table media_unlocks enable row level security;
alter table media_subscriptions enable row level security;
alter table media_earnings enable row level security;
alter table media_claims enable row level security;
alter table media_progress enable row level security;
alter table media_events enable row level security;

create or replace function public.cinema_setting(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (config_values ->> p_key)::numeric from platform_configurations where config_key = 'cinema_settings'), p_default)
$$;

-- Debits the buyer (non-withdrawable funds first) and records the ledger row.
create or replace function public.cinema_debit(p_user uuid, p_amount numeric, p_type wallet_transaction_ledger_type, p_ref uuid, p_meta jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_balance numeric; v_locked boolean;
begin
  perform ensure_wallet(p_user);
  select balance, is_locked into v_balance, v_locked from wallets where user_id = p_user and currency = 'PEW' for update;
  if v_locked then raise exception 'wallet is locked' using errcode = '55006'; end if;
  if v_balance < p_amount then raise exception 'insufficient balance' using errcode = '23514'; end if;
  update wallets set balance = balance - p_amount, withdrawable_balance = least(withdrawable_balance, balance - p_amount), updated_at = now()
   where user_id = p_user and currency = 'PEW';
  insert into wallet_ledger (wallet_id, amount, transaction_type, reference_id, metadata) values (p_user, -p_amount, p_type, p_ref, p_meta);
end $$;

create or replace function public.cinema_unlock(p_user uuid, p_title uuid)
returns numeric language plpgsql security definer set search_path = public as $$
declare t media_titles; v_share numeric;
begin
  select * into t from media_titles where id = p_title for update;
  if t.id is null or t.status <> 'published' then raise exception 'title not available' using errcode = 'P0002'; end if;
  if t.access <> 'paid' or (t.auto_free_at is not null and t.auto_free_at <= now()) then raise exception 'title does not need unlocking' using errcode = '22023'; end if;
  if t.creator_id = p_user then raise exception 'you own this title' using errcode = '22023'; end if;
  if exists (select 1 from media_unlocks where user_id = p_user and title_id = p_title) then return 0; end if;
  perform cinema_debit(p_user, t.price_pew, 'MEDIA_PURCHASE', p_title, jsonb_build_object('title_id', p_title, 'title', t.title, 'kind', t.kind));
  insert into media_unlocks (user_id, title_id, amount) values (p_user, p_title, t.price_pew);
  v_share := round(t.price_pew * cinema_setting('creator_share_pct', 70) / 100, 4);
  insert into media_earnings (creator_id, title_id, buyer_id, gross, amount, release_at)
  values (t.creator_id, p_title, p_user, t.price_pew, v_share, now() + make_interval(days => cinema_setting('escrow_days', 7)::int));
  update media_titles set unlocks = unlocks + 1, revenue_pew = revenue_pew + t.price_pew, updated_at = now() where id = p_title;
  return t.price_pew;
end $$;

create or replace function public.cinema_subscribe(p_user uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_price numeric := cinema_setting('subscription_price_pew', 500); v_exp timestamptz;
begin
  perform cinema_debit(p_user, v_price, 'MEDIA_SUBSCRIPTION', null, jsonb_build_object('months', 1));
  insert into media_subscriptions (user_id, expires_at) values (p_user, now() + interval '30 days')
  on conflict (user_id) do update set expires_at = greatest(media_subscriptions.expires_at, now()) + interval '30 days', updated_at = now()
  returning expires_at into v_exp;
  return v_exp;
end $$;

-- Pays creators once the escrow period passes, unless the title has an open copyright claim.
create or replace function public.cinema_release_earnings()
returns integer language plpgsql security definer set search_path = public as $$
declare r media_earnings; n integer := 0;
begin
  for r in select e.* from media_earnings e
            where e.status = 'held' and e.release_at <= now()
              and not exists (select 1 from media_claims c where c.title_id = e.title_id and c.status = 'open')
              and exists (select 1 from media_titles t where t.id = e.title_id and t.status = 'published')
            for update skip locked loop
    perform ensure_wallet(r.creator_id);
    update wallets set balance = balance + r.amount, withdrawable_balance = withdrawable_balance + r.amount, updated_at = now()
     where user_id = r.creator_id and currency = 'PEW';
    insert into wallet_ledger (wallet_id, amount, transaction_type, counterpart_id, reference_id, metadata)
    values (r.creator_id, r.amount, 'MEDIA_SALE', r.buyer_id, r.title_id, jsonb_build_object('title_id', r.title_id, 'gross', r.gross, 'earning_id', r.id));
    update media_earnings set status = 'released', released_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.cinema_track(p_title uuid, p_user uuid, p_event text, p_seconds integer, p_country text, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into media_events (title_id, user_id, event, seconds, country, device) values (p_title, p_user, p_event, greatest(coalesce(p_seconds, 0), 0), p_country, p_device);
  update media_titles set
    plays = plays + (p_event = 'play')::int,
    completes = completes + (p_event = 'complete')::int,
    likes = likes + (p_event = 'like')::int,
    shares = shares + (p_event = 'share')::int,
    watch_seconds = watch_seconds + case when p_event = 'progress' then least(greatest(coalesce(p_seconds, 0), 0), 120) else 0 end
  where id = p_title;
  if p_user is not null and p_event in ('progress', 'complete') then
    insert into media_progress (user_id, title_id, position_s, completed) values (p_user, p_title, coalesce(p_seconds, 0), p_event = 'complete')
    on conflict (user_id, title_id) do update set
      position_s = case when p_event = 'progress' then excluded.position_s else media_progress.position_s end,
      completed = media_progress.completed or excluded.completed, updated_at = now();
  end if;
end $$;

revoke all on function public.cinema_debit(uuid, numeric, wallet_transaction_ledger_type, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.cinema_unlock(uuid, uuid) from public, anon, authenticated;
revoke all on function public.cinema_subscribe(uuid) from public, anon, authenticated;
revoke all on function public.cinema_release_earnings() from public, anon, authenticated;
revoke all on function public.cinema_track(uuid, uuid, text, integer, text, text) from public, anon, authenticated;

select cron.schedule('cinema-release-earnings', '17 * * * *', 'select public.cinema_release_earnings()')
where not exists (select 1 from cron.job where jobname = 'cinema-release-earnings');
