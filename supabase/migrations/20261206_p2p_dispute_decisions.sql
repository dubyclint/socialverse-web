create function public.decide_p2p_dispute(p_trade uuid, p_actor uuid, p_action text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  trade record;
  ticket uuid;
begin
  if not public.p2p_is_staff(p_actor) then
    raise exception 'Dispute decider access required' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('release', 'cancel') or nullif(btrim(p_note), '') is null then
    raise exception 'Action and reason are required' using errcode = '22023';
  end if;
  select id, status, buyer_id, seller_id, support_ticket_id into trade
  from public.p2p_trades where id = p_trade for update;
  if not found then raise exception 'Trade not found' using errcode = 'P0002'; end if;
  if p_actor in (trade.buyer_id, trade.seller_id) then
    raise exception 'You cannot decide a trade you are part of' using errcode = '42501';
  end if;
  if trade.status <> 'disputed' then
    raise exception 'Only disputed trades are decided here' using errcode = '22023';
  end if;
  if p_action = 'release' then
    perform public.release_p2p_trade(p_trade, p_actor);
  else
    perform public.cancel_p2p_trade(p_trade, p_actor, p_note);
  end if;
  update public.p2p_trades set decided_by = p_actor, decision_note = p_note where id = p_trade;

  select id into ticket from public.support_tickets
  where trade_id = p_trade and category = 'p2p_dispute'
  order by (id = trade.support_ticket_id) desc nulls last, created_at desc limit 1;
  if ticket is not null then
    update public.support_tickets set status = 'resolved', resolved_at = now(), updated_at = now() where id = ticket;
    insert into public.support_messages (ticket_id, sender_id, is_staff, is_system, body)
    values (ticket, p_actor, true, true, 'Final decision: escrow ' ||
      case p_action when 'release' then 'released to the buyer' else 'returned to the seller' end || '. ' || p_note);
    insert into public.support_ticket_events (ticket_id, actor_id, action, detail)
    values (ticket, p_actor, 'decided_' || p_action, jsonb_build_object('note', p_note));
  end if;
end;
$$;
revoke all on function public.decide_p2p_dispute(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.decide_p2p_dispute(uuid, uuid, text, text) to service_role;
