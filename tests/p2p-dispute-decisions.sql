\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create table public."user" (user_id uuid, role text);
create table public.staff_roles (user_id uuid, role text);
create table public.p2p_trades (id uuid primary key, status text, buyer_id uuid, seller_id uuid, support_ticket_id uuid, decided_by uuid, decision_note text);
create table public.support_tickets (id uuid primary key, trade_id uuid, category text, status text, created_at timestamptz default now(), resolved_at timestamptz, updated_at timestamptz);
create table public.support_messages (ticket_id uuid, sender_id uuid, is_staff boolean, is_system boolean, body text);
create table public.support_ticket_events (ticket_id uuid, actor_id uuid, action text, detail jsonb);

\! sed -n '/^create or replace function public.p2p_is_staff(/,/^\$\$;/p' /repo/supabase/migrations/20261101_p2p_support.sql > /tmp/p2p_role_for_test.sql
\i /tmp/p2p_role_for_test.sql
create function public.release_p2p_trade(uuid, uuid) returns void language sql as
$$ update public.p2p_trades set status = 'released' where id = $1 $$;
create function public.cancel_p2p_trade(uuid, uuid, text) returns void language sql as
$$ update public.p2p_trades set status = 'cancelled' where id = $1 $$;

\ir ../supabase/migrations/20261206_p2p_dispute_decisions.sql
do $$
declare
  actor uuid := gen_random_uuid();
  trade uuid;
  ticket uuid;
  staff_role text;
begin
  foreach staff_role in array array['support_manager', 'dispute_decider', 'p2p_admin', 'support_agent'] loop
    trade := gen_random_uuid(); ticket := gen_random_uuid();
    delete from public.staff_roles where user_id = actor;
    insert into public.staff_roles values (actor, staff_role);
    insert into public.p2p_trades (id, status, buyer_id, seller_id) values (trade, 'disputed', gen_random_uuid(), gen_random_uuid());
    insert into public.support_tickets (id, trade_id, category, status) values (ticket, trade, 'p2p_dispute', 'open');
    if staff_role = 'support_agent' then
      begin
        perform public.decide_p2p_dispute(trade, actor, 'release', 'Proof reviewed');
        raise exception 'Support agent was allowed to decide';
      exception when insufficient_privilege then null; end;
    else
      perform public.decide_p2p_dispute(trade, actor, 'release', 'Proof reviewed');
      assert (select status from public.p2p_trades where id = trade) = 'released';
      assert (select status from public.support_tickets where id = ticket) = 'resolved';
      assert (select count(*) from public.support_ticket_events where ticket_id = ticket) = 1;
    end if;
  end loop;
  assert not has_function_privilege('authenticated', 'public.decide_p2p_dispute(uuid,uuid,text,text)', 'execute');
end $$;
rollback;
\echo P2P dispute decision assertions passed
