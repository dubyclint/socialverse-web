\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key);
create table public.pages (id uuid primary key, created_by_user_id uuid);
create table public.posts (
  id uuid primary key, user_id uuid, page_id uuid, is_draft boolean not null default false,
  scheduled_at timestamptz, views_count integer not null default 0, engaged_views_count integer not null default 0
);
create table public.post_views (post_id uuid, viewer_id uuid);

\ir ../supabase/migrations/20261205_post_view_sessions.sql

do $$
declare
  owner_id uuid := gen_random_uuid();
  viewer uuid := gen_random_uuid();
  post uuid := gen_random_uuid();
  session uuid := gen_random_uuid();
  page uuid := gen_random_uuid();
begin
  insert into auth.users values (owner_id), (viewer);
  insert into public.pages values (page, owner_id);
  insert into public.posts (id, page_id) values (post, page);
  assert public.record_post_view(post, owner_id, session, false) = 0;
  assert public.record_post_view(post, viewer, session, true) = 0;
  assert public.record_post_view(post, viewer, session, false) = 1;
  assert public.record_post_view(post, viewer, session, false) = 1;
  assert public.record_post_view(post, viewer, session, true) = 1;
  assert public.record_post_view(post, viewer, session, true) = 1;
  assert (select engaged_views_count from public.posts where id = post) = 1;
  assert (select count(*) from public.post_views) = 1;
  assert public.record_post_view(post, viewer, gen_random_uuid(), false) = 2;
  assert not has_function_privilege('authenticated', 'public.record_post_view(uuid,uuid,uuid,boolean)', 'execute');
  assert has_function_privilege('service_role', 'public.record_post_view(uuid,uuid,uuid,boolean)', 'execute');
end $$;
rollback;
\echo Post view session assertions passed
