-- Scheduled publishing for posts and Veeps (Veeps are video posts). Expand-only.
-- posts.scheduled_at already exists and every feed filters `scheduled_at is null`;
-- the worker publishes a due post by moving the time into scheduled_for and
-- stamping created_at so it surfaces as fresh.
alter table public.posts add column if not exists scheduled_for timestamptz;
create index if not exists posts_scheduled_due_idx on public.posts (scheduled_at) where scheduled_at is not null;

create or replace function public.publish_scheduled_posts() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with due as (
    select id from posts
     where scheduled_at is not null and scheduled_at <= now() and coalesce(is_draft, false) = false
     order by scheduled_at
     limit 500
     for update skip locked
  )
  update posts p
     set scheduled_for = p.scheduled_at, scheduled_at = null, created_at = now(), updated_at = now()
    from due where p.id = due.id;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.publish_scheduled_posts() from public, anon, authenticated;
