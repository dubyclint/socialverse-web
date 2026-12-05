-- Expand: one counted view per viewer per post per UTC day (ViorpViewsBadge / useTrackView).
alter table public.post_views add column if not exists view_day date not null default ((now() at time zone 'utc')::date);
alter table public.post_views add column if not exists surface text;
create unique index if not exists post_views_viewer_day_uidx on public.post_views (post_id, viewer_id, view_day) where viewer_id is not null;
alter table public.post_views enable row level security;

-- Returns true when the view was new (and the public counter incremented).
create or replace function public.record_post_view(p_post uuid, p_viewer uuid, p_surface text default 'feed', p_device text default null, p_country text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_new boolean := true;
begin
  if p_viewer is not null then
    insert into post_views (post_id, viewer_id, surface, device_type, country)
    values (p_post, p_viewer, p_surface, p_device, p_country)
    on conflict (post_id, viewer_id, view_day) where viewer_id is not null do nothing;
    get diagnostics v_new = row_count;
  else
    insert into post_views (post_id, viewer_id, surface, device_type, country) values (p_post, null, p_surface, p_device, p_country);
  end if;
  if v_new then update posts set views_count = views_count + 1 where id = p_post; end if;
  return v_new;
end;
$$;
revoke all on function public.record_post_view(uuid, uuid, text, text, text) from public, anon, authenticated;

-- Veep watch telemetry now only adds engaged views; the plain counter comes from record_post_view.
create or replace function public.veep_count_engaged(p_post uuid)
returns void language sql security definer set search_path = public as $$
  update posts set engaged_views_count = engaged_views_count + 1 where id = p_post
$$;
revoke all on function public.veep_count_engaged(uuid) from public, anon, authenticated;
