-- Durable background job queue (server/utils/job-queue.ts) and data retention.

create table if not exists public.job_queue (
  id bigserial primary key,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  attempts int not null default 0,
  max_attempts int not null default 5,
  run_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists job_queue_ready_idx on public.job_queue (run_at) where done_at is null;
alter table public.job_queue enable row level security;
-- No policies: only the service role touches the queue.

create or replace function public.claim_jobs(p_limit int default 20, p_lease_seconds int default 120)
returns setof public.job_queue
language sql
security definer
set search_path = public
as $$
  update public.job_queue j
     set locked_until = now() + make_interval(secs => p_lease_seconds),
         attempts = j.attempts + 1
   where j.id in (
     select id from public.job_queue
      where done_at is null
        and run_at <= now()
        and attempts < max_attempts
        and (locked_until is null or locked_until < now())
      order by run_at
      limit greatest(1, least(p_limit, 100))
      for update skip locked
   )
  returning j.*;
$$;
revoke all on function public.claim_jobs(int, int) from public, anon, authenticated;

-- Keeps the free-tier database small: drops logs and finished work nobody reads any more.
create or replace function public.prune_platform_data()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare n int := 0; c int;
begin
  delete from public.notifications where is_read and created_at < now() - interval '90 days'; get diagnostics c = row_count; n := n + c;
  delete from public.post_views where viewed_at < now() - interval '180 days'; get diagnostics c = row_count; n := n + c;
  delete from public.user_interactions where created_at < now() - interval '180 days'; get diagnostics c = row_count; n := n + c;
  delete from public.veep_events where created_at < now() - interval '180 days'; get diagnostics c = row_count; n := n + c;
  delete from public.ad_interactions where created_at < now() - interval '365 days'; get diagnostics c = row_count; n := n + c;
  -- Disappearing messages are hidden at expiry; the rows go a day later.
  delete from public.chat_messages where expires_at < now() - interval '1 day'; get diagnostics c = row_count; n := n + c;
  delete from public.job_queue where (done_at < now() - interval '7 days') or (done_at is null and attempts >= max_attempts and created_at < now() - interval '30 days'); get diagnostics c = row_count; n := n + c;
  return n;
end;
$$;
revoke all on function public.prune_platform_data() from public, anon, authenticated;

-- Nightly in the database as well (the app worker also runs it daily).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'viorp-prune-platform-data';
  perform cron.schedule('viorp-prune-platform-data', '17 3 * * *', 'select public.prune_platform_data()');
exception when others then
  raise notice 'pg_cron unavailable (%); the app worker runs prune_platform_data daily', sqlerrm;
end $$;
