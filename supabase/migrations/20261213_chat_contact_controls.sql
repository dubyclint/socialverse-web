-- Per-person contact restrictions (no admin needed) and admin-approved "hide my Message button from non-PALs".
create table if not exists public.chat_contact_restrictions (
  owner_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  block_messages boolean not null default true,
  block_voice boolean not null default true,
  block_video boolean not null default true,
  until timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, target_id),
  check (owner_id <> target_id)
);
create index if not exists chat_contact_restrictions_target_idx on public.chat_contact_restrictions (target_id, owner_id);
alter table public.chat_contact_restrictions enable row level security;
drop policy if exists "owner reads own restrictions" on public.chat_contact_restrictions;
create policy "owner reads own restrictions" on public.chat_contact_restrictions for select using (auth.uid() = owner_id);

create table if not exists public.message_privacy_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revoked', 'cancelled')),
  reason text,
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists message_privacy_requests_status_idx on public.message_privacy_requests (status, created_at);
alter table public.message_privacy_requests enable row level security;
drop policy if exists "user reads own message privacy" on public.message_privacy_requests;
create policy "user reads own message privacy" on public.message_privacy_requests for select using (auth.uid() = user_id);
