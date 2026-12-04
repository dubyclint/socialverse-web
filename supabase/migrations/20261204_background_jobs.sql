-- Background worker jobs (server/workers/jobs.ts). Each function is idempotent so a
-- duplicate run (two workers, or worker + inline web fallback) is harmless.

-- 24-hour statuses: soft-delete once expired so feeds/tray queries stay small.
create or replace function public.expire_user_statuses(p_limit int default 1000)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v_count int;
begin
  with due as (
    select id from public.user_statuses
     where deleted_at is null and expires_at is not null and expires_at <= now()
     order by expires_at limit p_limit
     for update skip locked
  )
  update public.user_statuses s set deleted_at = now() from due where s.id = due.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- P2P escrow timer: an unpaid trade past its 45-minute window returns escrow to the seller
-- (the same path a seller can take manually via cancel_p2p_trade).
create or replace function public.expire_p2p_trades(p_limit int default 200)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v_t record; v_count int := 0;
begin
  for v_t in
    select id, seller_id from public.p2p_trades
     where status in ('created', 'funded') and paid_declared_at is null
       and expires_at is not null and expires_at <= now()
     order by expires_at limit p_limit
     for update skip locked
  loop
    begin
      perform public.cancel_p2p_trade(v_t.id, v_t.seller_id, 'Payment window expired');
      v_count := v_count + 1;
    exception when others then
      raise warning 'expire_p2p_trades % failed: %', v_t.id, sqlerrm;
    end;
  end loop;
  return v_count;
end;
$$;

-- Dispute timer: disputes untouched for p_hours are escalated so a decider picks them up.
create or replace function public.escalate_stale_p2p_disputes(p_hours int default 24)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v_count int;
begin
  with due as (
    select tk.id from public.support_tickets tk
      join public.p2p_trades t on t.id = tk.trade_id
     where tk.category = 'p2p_dispute' and t.status = 'disputed'
       and tk.status in ('open', 'pending') and tk.updated_at < now() - make_interval(hours => p_hours)
     for update of tk skip locked
  )
  update public.support_tickets tk
     set status = 'escalated', priority = 'urgent', escalated_at = now(), updated_at = now(),
         escalation_note = coalesce(tk.escalation_note, 'Auto-escalated: no decision within ' || p_hours || 'h')
    from due where tk.id = due.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_user_statuses(int) from public, anon, authenticated;
revoke all on function public.expire_p2p_trades(int) from public, anon, authenticated;
revoke all on function public.escalate_stale_p2p_disputes(int) from public, anon, authenticated;
