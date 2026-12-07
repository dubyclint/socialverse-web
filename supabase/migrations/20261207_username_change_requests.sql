-- Username changes need staff approval (one every 180 days); full name stays one change per 120 days,
-- now also covering display_name and updates made through the profiles view. Expand-only.
create table if not exists public.username_change_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  old_username text not null,
  new_username text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists username_change_requests_one_pending
  on public.username_change_requests (user_id) where status = 'pending';
create index if not exists username_change_requests_status_idx
  on public.username_change_requests (status, created_at desc);
-- Server (service role) only.
alter table public.username_change_requests enable row level security;
revoke all on public.username_change_requests from anon, authenticated;

create or replace function public.enforce_full_name_window()
returns trigger
language plpgsql
as $$
begin
  if new.full_name is not distinct from old.full_name
     and new.display_name is not distinct from old.display_name then
    new.full_name_changed_at := old.full_name_changed_at;
    return new;
  end if;

  -- auth.role() comes from the request JWT, so this also covers SECURITY DEFINER paths (profiles view).
  if (current_user = 'authenticated' or auth.role() = 'authenticated')
     and old.full_name_changed_at is not null
     and old.full_name_changed_at > now() - interval '120 days' then
    raise exception 'You can change your full name again on %',
      to_char(old.full_name_changed_at + interval '120 days', 'Dy Mon DD YYYY')
      using errcode = 'P0001';
  end if;

  new.full_name_changed_at := now();
  return new;
end;
$$;

drop trigger if exists user_full_name_window on public."user";
create trigger user_full_name_window
  before update of full_name, display_name on public."user"
  for each row execute function public.enforce_full_name_window();
