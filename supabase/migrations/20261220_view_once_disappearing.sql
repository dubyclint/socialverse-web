-- View Once chat media: private bucket, per-message flag, per-viewer record, burn marker.
alter table public.chat_messages
  add column if not exists is_view_once boolean not null default false,
  add column if not exists viewed_at timestamptz,
  add column if not exists view_once_burn_at timestamptz,
  add column if not exists view_once_burned_at timestamptz;

create index if not exists chat_messages_view_once_burn_idx
  on public.chat_messages (view_once_burn_at)
  where is_view_once and view_once_burned_at is null;

create table if not exists public.chat_message_views (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null,
  viewed_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.chat_message_views enable row level security;
drop policy if exists chat_message_views_member_read on public.chat_message_views;
create policy chat_message_views_member_read on public.chat_message_views for select using (
  exists (
    select 1 from public.chat_messages m
    join public.chat_room_members r on r.room_id = m.room_id
    where m.id = chat_message_views.message_id and r.user_id = auth.uid()
  )
);
-- Writes only through the server (service role).

-- No storage policies on purpose: only the service role and one-off signed URLs reach these files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-view-once', 'chat-view-once', false, 52428800, array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','video/mp4','video/quicktime','video/webm','video/3gpp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
