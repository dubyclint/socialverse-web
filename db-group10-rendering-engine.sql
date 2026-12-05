-- ============================================================================
-- GROUP 10: Rendering engine (Chasi task 6) — Expand phase only.
-- `user` is the profile table (the spec's user_profiles). posts.language/country
-- stay as-is and are kept in sync with the new language_tag/country_code columns
-- by trigger until the Contract step drops the old columns.
-- ============================================================================

-- 1. Localization & cold-start geo on the profile ----------------------------
alter table public."user" add column if not exists country_code varchar(2);
alter table public."user" add column if not exists device_locale varchar(10);
alter table public."user" add column if not exists sim_country_origin varchar(2);
alter table public."user" add column if not exists primary_language varchar(5) not null default 'en';
alter table public."user" add column if not exists custom_languages text[] not null default '{}';
do $$ begin
  alter table public."user" add constraint user_custom_languages_cap check (cardinality(custom_languages) <= 5);
exception when duplicate_object then null; end $$;
alter table public."user" add column if not exists composite_lang_geo text
  generated always as ((primary_language)::text || ':' || coalesce((country_code)::text, 'XX')) stored;
create index if not exists idx_user_lang_geo on public."user" (composite_lang_geo);

update public."user" set country_code = upper(phone_country), sim_country_origin = upper(phone_country)
where country_code is null and phone_country ~ '^[A-Za-z]{2}$';

-- 2. 24-hour language override window -----------------------------------------
-- expires_at is a plain column (now() is not immutable, so it can't be generated).
create table if not exists public.user_language_overrides (
  override_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  language_code varchar(5) not null,
  activated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists idx_language_overrides_active on public.user_language_overrides (user_id, expires_at desc);
alter table public.user_language_overrides enable row level security;
drop policy if exists language_overrides_own on public.user_language_overrides;
create policy language_overrides_own on public.user_language_overrides for select using (auth.uid() = user_id);

-- 3. Post language / ranking metadata -----------------------------------------
alter table public.posts add column if not exists language_tag varchar(5);
alter table public.posts add column if not exists country_code varchar(2);
alter table public.posts add column if not exists view_velocity numeric(12,4) not null default 0;
alter table public.posts add column if not exists prev_view_velocity numeric(12,4) not null default 0;
alter table public.posts add column if not exists completion_rate numeric(5,4) not null default 0;
alter table public.posts add column if not exists momentum_score numeric(12,4) not null default 0;
alter table public.posts add column if not exists momentum_retained boolean not null default false;
alter table public.posts add column if not exists is_admin_pushed boolean not null default false;
alter table public.posts add column if not exists half_life_hours int not null default 24;
alter table public.posts add column if not exists detected_language varchar(8);
alter table public.posts add column if not exists language_confidence numeric(5,4);
alter table public.posts add column if not exists is_universal_audio boolean not null default false;
alter table public.posts add column if not exists tag_match_status varchar(20) not null default 'verified';
do $$ begin
  alter table public.posts add constraint posts_tag_match_status_chk
    check (tag_match_status in ('verified', 'mismatch', 'universal', 'pending', 'unverifiable'));
exception when duplicate_object then null; end $$;

update public.posts set language_tag = left(language, 5) where language_tag is null and language is not null;
update public.posts set country_code = upper(left(country, 2)) where country_code is null and country ~ '^[A-Za-z]{2}';

create index if not exists idx_posts_routing on public.posts (language_tag, country_code, momentum_score desc);
create index if not exists idx_posts_velocity on public.posts (view_velocity desc);
create index if not exists idx_posts_retained on public.posts (momentum_score desc) where momentum_retained;
create index if not exists idx_posts_moving on public.posts (id) where view_velocity > 0 or momentum_retained;
create index if not exists idx_posts_tag_match on public.posts (tag_match_status) where tag_match_status in ('pending', 'mismatch');

-- Old and new columns stay in sync during Expand (app writes either).
create or replace function public.posts_sync_lang_geo() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.language_tag is distinct from old.language_tag then
    -- posts.language is ISO 639-1 only (posts_language_check); 'zxx' and other non-2-letter tags leave it null.
    if new.language_tag is not null then new.language := case when new.language_tag ~ '^[a-z]{2}($|-)' then left(new.language_tag, 2) end; end if;
  end if;
  if new.language_tag is null and new.language is not null then new.language_tag := left(new.language, 5); end if;
  if tg_op = 'INSERT' or new.country_code is distinct from old.country_code then
    if new.country_code is not null then new.country := new.country_code; end if;
  end if;
  if new.country_code is null and new.country ~ '^[A-Za-z]{2}' then new.country_code := upper(left(new.country, 2)); end if;
  if new.language_tag = 'zxx' then new.is_universal_audio := true; end if;
  return new;
end $$;
drop trigger if exists posts_sync_lang_geo on public.posts;
create trigger posts_sync_lang_geo before insert or update of language, language_tag, country, country_code on public.posts
for each row execute function public.posts_sync_lang_geo();

-- 4. Per-minute momentum refresh (worker) -------------------------------------
-- velocity = views/min over the last 10 min; acceleration = velocity / previous velocity;
-- momentum decays by half_life_hours unless the post is "significant" and still accelerating
-- (Momentum Persistence): it keeps its slot until velocity drops 10% or it is overtaken.
create or replace function public.refresh_post_momentum() returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  with active as (
    select distinct v.post_id as id from post_views v where v.viewed_at >= now() - interval '10 minutes'
    union
    select p.id from posts p where p.momentum_retained or p.view_velocity > 0
  ), stats as (
    select a.id,
      coalesce((select count(*) from post_views v where v.post_id = a.id and v.viewed_at >= now() - interval '10 minutes'), 0)::numeric / 10 as vel,
      coalesce((select avg(case when e.completed then 1 else 0 end) from veep_events e where e.post_id = a.id and e.created_at >= now() - interval '24 hours'), 0)::numeric as comp
    from active a
  ), scored as (
    select p.id, s.vel, least(s.comp, 1) as comp,
      s.vel * (1 + least(s.comp, 1))
        * greatest(0.5, least(3, case when p.view_velocity > 0 then s.vel / p.view_velocity else 1 end))
        * case when p.is_admin_pushed then 2 else 1 end as raw,
      extract(epoch from now() - p.created_at) / 3600 as age_h, p.half_life_hours, p.view_velocity as prev, p.momentum_retained, p.views_count
    from posts p join stats s on s.id = p.id
  )
  update posts p set
    prev_view_velocity = sc.prev,
    view_velocity = sc.vel,
    completion_rate = sc.comp,
    momentum_retained = case
      when sc.momentum_retained then sc.vel >= sc.prev * 0.9 and sc.vel > 0
      else sc.vel >= greatest(1, sc.prev) and sc.comp >= 0.4 and coalesce(sc.views_count, 0) >= 50 end,
    momentum_score = round((sc.raw * case
      when sc.momentum_retained and sc.vel >= sc.prev * 0.9 then 1
      else power(0.5, sc.age_h / greatest(sc.half_life_hours, 1)) end)::numeric, 4)
  from scored sc where sc.id = p.id;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.refresh_post_momentum() from public, anon, authenticated;

-- 5. Veep Global slot allocation (DRSC) ---------------------------------------
-- Viewer's country: up to 3 slots. Every other country: 1 slot, expanding to 3 when the
-- post is admin-pushed or in the top 5% of view velocity. Language-first: only posts in the
-- viewer's languages (or universal audio) compete, regardless of border.
create or replace function public.get_veep_global_stream(p_languages text[], p_user_country text, p_limit int default 30)
returns table (post_id uuid, country_code varchar, momentum_score numeric, slot_allocation_type text)
language sql stable security definer set search_path = public as $$
  with cand as (
    select p.id, p.country_code, p.momentum_score, p.is_admin_pushed,
      row_number() over (partition by coalesce(p.country_code, 'XX') order by p.is_admin_pushed desc, p.momentum_score desc) as rn,
      percent_rank() over (order by p.view_velocity) as vel_rank
    from posts p
    where p.is_draft = false and p.scheduled_at is null and p.privacy = 'public'
      and cardinality(p.media_urls) > 0
      and (p.created_at >= now() - interval '7 days' or p.momentum_retained)
      and (p.language_tag = any(p_languages) or p.is_universal_audio)
  )
  select c.id, c.country_code, c.momentum_score,
    case when c.country_code = p_user_country then 'Local/Sovereign Priority'
         when c.rn = 1 then 'Global Commonwealth Slot'
         when c.is_admin_pushed then 'Admin Override Slot'
         else 'High-Velocity Expansion Slot' end
  from cand c
  where (c.country_code = p_user_country and c.rn <= 3)
     or c.rn = 1
     or (c.rn <= 3 and (c.is_admin_pushed or c.vel_rank >= 0.95))
  order by (c.country_code = p_user_country) desc, c.momentum_score desc
  limit greatest(1, least(p_limit, 100))
$$;
revoke all on function public.get_veep_global_stream(text[], text, int) from public, anon;
grant execute on function public.get_veep_global_stream(text[], text, int) to authenticated;

-- 6. Language-detection queue (workers/language-detect) ------------------------
create table if not exists public.language_detection_jobs (
  post_id uuid primary key references public.posts(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'done', 'failed')),
  attempts int not null default 0,
  locked_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_language_jobs_queue on public.language_detection_jobs (status, created_at);
alter table public.language_detection_jobs enable row level security;

create or replace function public.posts_mark_language_pending() returns trigger language plpgsql as $$
begin
  if cardinality(new.media_urls) > 0 or length(coalesce(new.content, '')) >= 20 then
    if not new.is_universal_audio then new.tag_match_status := 'pending'; end if;
  end if;
  return new;
end $$;
drop trigger if exists posts_mark_language_pending on public.posts;
create trigger posts_mark_language_pending before insert on public.posts
for each row execute function public.posts_mark_language_pending();

create or replace function public.posts_enqueue_language_detection() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tag_match_status = 'pending' then
    insert into language_detection_jobs (post_id) values (new.id) on conflict (post_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists posts_enqueue_language_detection on public.posts;
create trigger posts_enqueue_language_detection after insert on public.posts
for each row execute function public.posts_enqueue_language_detection();

-- Claims up to p_limit jobs (stale 'processing' locks older than 15 min are reclaimed).
create or replace function public.claim_language_detection_jobs(p_limit int default 5)
returns table (post_id uuid, media_urls text[], content text, language_tag varchar)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with picked as (
    select j.post_id from language_detection_jobs j
    where (j.status = 'queued' or (j.status = 'processing' and j.locked_at < now() - interval '15 minutes'))
      and j.attempts < 3
    order by j.created_at
    limit greatest(1, least(p_limit, 50))
    for update skip locked
  ), upd as (
    update language_detection_jobs j set status = 'processing', locked_at = now(), attempts = j.attempts + 1, updated_at = now()
    from picked where j.post_id = picked.post_id returning j.post_id
  )
  select p.id, p.media_urls, p.content, p.language_tag from posts p join upd on upd.post_id = p.id;
end $$;

-- Writes the worker's verdict. Detected language must agree with the creator's tag
-- (confidence >= 0.6) to be 'verified'; untagged posts adopt the detected language.
create or replace function public.complete_language_detection(
  p_post uuid, p_detected text, p_confidence numeric, p_universal boolean, p_error text default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_tag text;
begin
  if p_error is not null then
    update language_detection_jobs set status = case when attempts >= 3 then 'failed' else 'queued' end, error = left(p_error, 500), updated_at = now() where post_id = p_post;
    if (select status from language_detection_jobs where post_id = p_post) = 'failed' then
      update posts set tag_match_status = 'unverifiable' where id = p_post;
    end if;
    return;
  end if;
  select language_tag into v_tag from posts where id = p_post;
  update posts set
    detected_language = left(p_detected, 8),
    language_confidence = p_confidence,
    is_universal_audio = coalesce(p_universal, false) or v_tag = 'zxx',
    language_tag = case when v_tag is null and p_detected is not null and p_confidence >= 0.6 then left(p_detected, 5) else v_tag end,
    tag_match_status = case
      when coalesce(p_universal, false) and p_detected is null then 'universal'
      when p_detected is null or p_confidence < 0.6 then 'unverifiable'
      when v_tag is null or v_tag = left(p_detected, 2) then 'verified'
      else 'mismatch' end
  where id = p_post;
  update language_detection_jobs set status = 'done', error = null, updated_at = now() where post_id = p_post;
end $$;
revoke all on function public.claim_language_detection_jobs(int) from public, anon, authenticated;
revoke all on function public.complete_language_detection(uuid, text, numeric, boolean, text) from public, anon, authenticated;

-- Contract (later release, after every client writes language_tag/country_code):
--   drop trigger posts_sync_lang_geo; alter table posts drop column language, drop column country;
