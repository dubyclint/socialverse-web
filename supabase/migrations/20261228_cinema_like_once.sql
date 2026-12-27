-- A viewer's like counts once per title.
create or replace function public.cinema_track(p_title uuid, p_user uuid, p_event text, p_seconds integer, p_country text, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_event = 'like' and (p_user is null or exists (select 1 from media_events where title_id = p_title and user_id = p_user and event = 'like')) then return; end if;
  insert into media_events (title_id, user_id, event, seconds, country, device) values (p_title, p_user, p_event, greatest(coalesce(p_seconds, 0), 0), p_country, p_device);
  update media_titles set
    plays = plays + (p_event = 'play')::int,
    completes = completes + (p_event = 'complete')::int,
    likes = likes + (p_event = 'like')::int,
    shares = shares + (p_event = 'share')::int,
    watch_seconds = watch_seconds + case when p_event = 'progress' then least(greatest(coalesce(p_seconds, 0), 0), 120) else 0 end
  where id = p_title;
  if p_user is not null and p_event in ('progress', 'complete') then
    insert into media_progress (user_id, title_id, position_s, completed) values (p_user, p_title, coalesce(p_seconds, 0), p_event = 'complete')
    on conflict (user_id, title_id) do update set
      position_s = case when p_event = 'progress' then excluded.position_s else media_progress.position_s end,
      completed = media_progress.completed or excluded.completed, updated_at = now();
  end if;
end $$;
revoke all on function public.cinema_track(uuid, uuid, text, integer, text, text) from public, anon, authenticated;
