\set ON_ERROR_STOP on
begin;

create role anon;
create role authenticated;
create role service_role;
create table public.user_statuses (id integer primary key, expires_at timestamptz, deleted_at timestamptz);
create table public.p2p_trades (
  id integer primary key, status text, expires_at timestamptz, paid_declared_at timestamptz, support_ticket_id integer
);
create table public.security_alerts (kind text, subject_id integer, severity text, detail jsonb);
create table public.support_tickets (
  id integer primary key, trade_id integer, category text, status text, priority text,
  created_at timestamptz, updated_at timestamptz, escalated_at timestamptz, escalation_note text
);
create table public.support_ticket_events (ticket_id integer, action text, detail jsonb);
grant select, insert, update on all tables in schema public to service_role;

\ir ../supabase/migrations/20261204_background_timers.sql

insert into public.user_statuses values
  (1, now() - interval '1 minute', null), (2, now() + interval '1 minute', null), (3, now(), now() - interval '2 minutes');
insert into public.p2p_trades values
  (1, 'funded', now() - interval '1 minute', null, null), (2, 'funded', now() - interval '1 minute', now(), null),
  (3, 'funded', now() + interval '1 minute', null, null), (4, 'disputed', now(), now(), 10),
  (5, 'cancelled', now(), null, 11), (6, 'disputed', now(), now(), 12);
insert into public.support_tickets (id, trade_id, category, status, created_at) values
  (10, 4, 'p2p_dispute', 'pending', now() - interval '60 minutes'),
  (11, 5, 'p2p_dispute', 'open', now() - interval '60 minutes'),
  (12, 6, 'p2p_dispute', 'open', now() - interval '1 minute');

set local role service_role;
do $$
begin
  if has_function_privilege('authenticated', 'public.run_background_timers(integer)', 'execute')
    or has_function_privilege('anon', 'public.run_background_timers(integer)', 'execute') then
    raise exception 'non-service roles can run timers';
  end if;
  if public.run_background_timers() <> '{"expired_statuses":1,"escrow_timeouts":2,"escalated_disputes":0}'::jsonb then
    raise exception 'unexpected first pass result';
  end if;
  if public.run_background_timers(45) <> '{"expired_statuses":0,"escrow_timeouts":0,"escalated_disputes":1}'::jsonb then
    raise exception 'unexpected escalation pass result';
  end if;
  if public.run_background_timers(45) <> '{"expired_statuses":0,"escrow_timeouts":0,"escalated_disputes":0}'::jsonb then
    raise exception 'timers were not idempotent';
  end if;
  if not exists (select 1 from public.user_statuses where id = 1 and deleted_at = expires_at)
    or exists (select 1 from public.user_statuses where id = 2 and deleted_at is not null)
    or exists (select 1 from public.user_statuses where id = 3 and deleted_at <> now() - interval '2 minutes')
    or exists (select 1 from public.p2p_trades where id in (1, 2) and status <> 'funded')
    or not exists (select 1 from public.security_alerts where subject_id = 2 and detail->>'payment_declared' = 'true')
    or not exists (select 1 from public.support_tickets where id = 10 and priority = 'urgent' and status = 'escalated')
    or not exists (select 1 from public.support_ticket_events where ticket_id = 10 and action = 'escalate') then
    raise exception 'unexpected status, trade or dispute state';
  end if;
end;
$$;
rollback;
\echo Background timer integration assertions passed
