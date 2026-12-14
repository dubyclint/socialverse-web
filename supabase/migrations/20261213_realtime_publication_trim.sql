-- Realtime decodes WAL for every published table. The apps only subscribe to `notifications`
-- via postgres_changes (chat, typing, streams and statuses go over Socket.IO), so stop publishing the rest.
do $$
declare t text;
begin
  foreach t in array array['chat_messages','chat_typing_status','comments','posts','stream_chats','streams','user_statuses'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;
