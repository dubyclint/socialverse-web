-- Expand-only: aggregated audience/activity insights for the control dashboard (one round trip, no row export).
create index if not exists user_last_seen_idx on public."user" (last_seen desc);
create index if not exists post_views_viewed_at_idx on public.post_views (viewed_at desc);

create or replace function public.admin_audience_insights(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(p_days, 365)));
  v_out jsonb := '{}'::jsonb;
  v_usage jsonb := '{}'::jsonb;
  v_n bigint;
  r record;
begin
  v_out := v_out || jsonb_build_object(
    'totals', (select jsonb_build_object(
      'users', count(*),
      'dau', count(*) filter (where last_seen >= now() - interval '1 day'),
      'wau', count(*) filter (where last_seen >= now() - interval '7 days'),
      'mau', count(*) filter (where last_seen >= now() - interval '30 days'),
      'new_in_window', count(*) filter (where created_at >= v_since)) from "user"),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'count', c) order by c desc) from (
      select coalesce(nullif(upper(phone_country), ''), 'Unknown') k, count(*) c from "user" group by 1 order by 2 desc limit 25) t), '[]'::jsonb),
    'gender', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'count', c) order by c desc) from (
      select coalesce(nullif(lower(gender), ''), 'unspecified') k, count(*) c from "user" group by 1) t), '[]'::jsonb),
    'age', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'count', c) order by o) from (
      select case when a is null then 'Unknown' when a < 13 then 'Under 13' when a <= 25 then '13-25' when a <= 40 then '26-40'
                  when a <= 60 then '41-60' when a <= 64 then '61-64' else '65+' end k,
             min(coalesce(a, 999)) o, count(*) c
      from (select extract(year from age(birth_date))::int a from "user") s group by 1) t), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'count', c) order by h) from (
      select extract(hour from viewed_at at time zone 'utc')::int h, count(*) c from post_views where viewed_at >= now() - interval '7 days' group by 1) t), '[]'::jsonb)
  );
  -- Feature usage in the window; tables that are absent in an environment are skipped.
  for r in select * from (values
    ('posts', 'posts', 'created_at'), ('views', 'post_views', 'viewed_at'), ('chat_messages', 'chat_messages', 'created_at'),
    ('statuses', 'user_statuses', 'created_at'), ('streams', 'streams', 'created_at'), ('gifts', 'gift_transactions', 'created_at'),
    ('p2p_trades', 'p2p_trades', 'created_at'), ('support_tickets', 'support_tickets', 'created_at'), ('statements', 'wallet_statements', 'created_at')
  ) as f(label, tbl, col) loop
    if to_regclass('public.' || r.tbl) is not null then
      execute format('select count(*) from public.%I where %I >= $1', r.tbl, r.col) into v_n using v_since;
      v_usage := v_usage || jsonb_build_object(r.label, v_n);
    end if;
  end loop;
  return v_out || jsonb_build_object('usage', v_usage, 'surfaces', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'count', c) order by c desc) from (
    select coalesce(surface, 'other') k, count(*) c from post_views where viewed_at >= v_since group by 1) t), '[]'::jsonb), 'days', p_days);
end $$;
revoke all on function public.admin_audience_insights(int) from public, anon, authenticated;
