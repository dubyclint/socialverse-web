-- Direct Supabase inserts must honour comment locks too (the API already does).
drop policy if exists post_comments_write_own on public.post_comments;
create policy post_comments_write_own on public.post_comments
  for insert to authenticated with check (
    user_id = auth.uid()
    and not exists (
      select 1 from public.posts p
      where p.id = post_id and p.comments_locked
        and p.user_id <> auth.uid()
        and not (p.page_id is not null and exists (
          select 1 from public.page_admins pa where pa.page_id = p.page_id and pa.user_id = auth.uid()))
    )
  );

-- The linked owner stays private unless the Page shows it; the API (service role) still reads it.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'pages' and column_name <> 'created_by_user_id';
  execute 'revoke select on public.pages from anon, authenticated';
  execute format('grant select (%s) on public.pages to anon, authenticated', cols);
end $$;
