create index if not exists user_statuses_expiry_idx
  on public.user_statuses (expires_at) where deleted_at is null;

create index if not exists p2p_trades_funded_expiry_idx
  on public.p2p_trades (expires_at) where status = 'funded';

create unique index if not exists p2p_escrow_timeout_alert_idx
  on public.security_alerts (subject_id) where kind = 'P2P_ESCROW_PAYMENT_WINDOW_ELAPSED';

create index if not exists p2p_dispute_escalation_idx
  on public.support_tickets (created_at)
  where category = 'p2p_dispute' and status in ('open', 'pending') and escalated_at is null;

create or replace function public.run_background_timers(p_dispute_minutes integer default null)
returns jsonb language plpgsql set search_path to '' as $$
declare
  v_statuses integer;
  v_escrow integer;
  v_disputes integer := 0;
begin
  if p_dispute_minutes is not null and p_dispute_minutes not between 1 and 525600 then
    raise exception 'invalid dispute escalation interval' using errcode = '22023';
  end if;

  with due as (
    select s.id from public.user_statuses s
    where s.deleted_at is null and s.expires_at <= now()
    order by s.expires_at limit 500 for update skip locked
  )
  update public.user_statuses s set deleted_at = s.expires_at
  from due where s.id = due.id;
  get diagnostics v_statuses = row_count;

  -- An unmarked external payment may still have been sent. Leave the trade
  -- disputable and the escrow untouched; the current flow requires review.
  insert into public.security_alerts (kind, subject_id, severity, detail)
  select 'P2P_ESCROW_PAYMENT_WINDOW_ELAPSED', t.id, 'WARNING',
    jsonb_build_object('expires_at', t.expires_at, 'payment_declared', t.paid_declared_at is not null)
  from public.p2p_trades t
  where t.status = 'funded' and t.expires_at <= now()
    and not exists (
      select 1 from public.security_alerts a
      where a.kind = 'P2P_ESCROW_PAYMENT_WINDOW_ELAPSED' and a.subject_id = t.id
    )
  order by t.expires_at limit 500 for update of t skip locked
  on conflict (subject_id) where kind = 'P2P_ESCROW_PAYMENT_WINDOW_ELAPSED' do nothing;
  get diagnostics v_escrow = row_count;

  if p_dispute_minutes is not null then
    with due as (
      select s.id from public.support_tickets s
      join public.p2p_trades t on t.id = s.trade_id and t.support_ticket_id = s.id
      where s.category = 'p2p_dispute' and s.status in ('open', 'pending')
        and s.escalated_at is null and t.status = 'disputed'
        and s.created_at <= now() - make_interval(mins => p_dispute_minutes)
      order by s.created_at limit 500 for update of t, s skip locked
    ), escalated as (
      update public.support_tickets s
      set status = 'escalated', priority = 'urgent', escalated_at = now(), updated_at = now(),
        escalation_note = 'Open P2P dispute exceeded the configured review window.'
      from due where due.id = s.id returning s.id
    )
    insert into public.support_ticket_events (ticket_id, action, detail)
    select id, 'escalate', jsonb_build_object('source', 'timer', 'after_minutes', p_dispute_minutes)
    from escalated;
    get diagnostics v_disputes = row_count;
  end if;

  return jsonb_build_object('expired_statuses', v_statuses, 'escrow_timeouts', v_escrow, 'escalated_disputes', v_disputes);
end;
$$;

revoke execute on function public.run_background_timers(integer) from public, anon, authenticated;
grant execute on function public.run_background_timers(integer) to service_role;
