-- Direct inserts into chat_messages (RLS path) get the same contact rules as the API/socket:
-- blocks, the recipient's message restriction, and admin-approved PALs-only messaging. 1:1 personal rooms only.
create or replace function public.chat_contact_allowed(p_room_id uuid)
returns boolean
language sql stable security definer
set search_path to 'public'
as $$
  with room as (
    select coalesce(is_group_chat, false) or page_id is not null as open_room from chat_rooms where id = p_room_id
  ), peer as (
    select m.user_id from chat_room_members m where m.room_id = p_room_id and m.user_id <> auth.uid()
  )
  select coalesce((select open_room from room), true)
    or (select count(*) from peer) <> 1
    or not exists (
      select 1 from peer p
      where exists (
          select 1 from user_blocks b
          where (b.blocker_id = auth.uid() and b.blocked_id = p.user_id) or (b.blocker_id = p.user_id and b.blocked_id = auth.uid())
        )
        or exists (
          select 1 from chat_contact_restrictions r
          where r.owner_id = p.user_id and r.target_id = auth.uid() and r.block_messages and r.until > now()
        )
        or (
          exists (select 1 from message_privacy_requests q where q.user_id = p.user_id and q.status = 'approved')
          and not exists (
            select 1 from pals x
            where x.status = 'accepted'
              and ((x.user_id = auth.uid() and x.pal_id = p.user_id) or (x.user_id = p.user_id and x.pal_id = auth.uid()))
          )
        )
    );
$$;

drop policy if exists chat_messages_send on public.chat_messages;
create policy chat_messages_send on public.chat_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_chat_room_member(room_id) and public.chat_contact_allowed(room_id));
