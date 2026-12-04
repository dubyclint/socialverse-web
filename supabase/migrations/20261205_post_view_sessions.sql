create table public.post_view_sessions (
  post_id uuid not null references public.posts(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  engaged boolean not null default false,
  primary key (post_id, viewer_id, session_id)
);
alter table public.post_view_sessions enable row level security;
revoke all on public.post_view_sessions from public, anon, authenticated;

create function public.record_post_view(p_post uuid, p_viewer uuid, p_session uuid, p_upgrade boolean)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  target record;
  changed integer;
  total integer;
begin
  select p.user_id, p.page_id, p.views_count into target
  from public.posts p where p.id = p_post and not p.is_draft and p.scheduled_at is null
  for update;
  if not found then return null; end if;

  if target.user_id = p_viewer or exists (
    select 1 from public.pages where id = target.page_id and created_by_user_id = p_viewer
  ) then
    return target.views_count;
  end if;

  if p_upgrade then
    update public.post_view_sessions set engaged = true
    where post_id = p_post and viewer_id = p_viewer and session_id = p_session and not engaged;
  else
    insert into public.post_view_sessions (post_id, viewer_id, session_id)
    values (p_post, p_viewer, p_session) on conflict do nothing;
  end if;
  get diagnostics changed = row_count;
  if changed = 0 then return target.views_count; end if;

  if not p_upgrade then
    insert into public.post_views (post_id, viewer_id) values (p_post, p_viewer);
  end if;
  update public.posts
  set views_count = views_count + case when p_upgrade then 0 else 1 end,
      engaged_views_count = engaged_views_count + case when p_upgrade then 1 else 0 end
  where id = p_post returning views_count into total;
  return total;
end;
$$;
revoke all on function public.record_post_view(uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.record_post_view(uuid, uuid, uuid, boolean) to service_role;
