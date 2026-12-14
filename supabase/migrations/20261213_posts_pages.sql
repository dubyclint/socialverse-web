-- Posts: comment lock + quote-graphic style. Pages: owner visibility (hidden by default) and Page-as-follower edges.
alter table public.posts add column if not exists comments_locked boolean not null default false;
alter table public.posts add column if not exists post_style jsonb;
alter table public.pages add column if not exists show_owner boolean not null default false;

-- A Page following a person or another Page, independent of the owner's personal follows.
create table if not exists public.page_follow_edges (
  id uuid primary key default gen_random_uuid(),
  follower_page_id uuid not null references public.pages(id) on delete cascade,
  target_user_id uuid references auth.users(id) on delete cascade,
  target_page_id uuid references public.pages(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((target_user_id is null) <> (target_page_id is null)),
  check (target_page_id is null or target_page_id <> follower_page_id)
);
create unique index if not exists page_follow_edges_user_uniq on public.page_follow_edges (follower_page_id, target_user_id) where target_user_id is not null;
create unique index if not exists page_follow_edges_page_uniq on public.page_follow_edges (follower_page_id, target_page_id) where target_page_id is not null;
create index if not exists page_follow_edges_target_page_idx on public.page_follow_edges (target_page_id) where target_page_id is not null;
create index if not exists page_follow_edges_target_user_idx on public.page_follow_edges (target_user_id) where target_user_id is not null;
alter table public.page_follow_edges enable row level security;
