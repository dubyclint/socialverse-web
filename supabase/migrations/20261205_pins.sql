-- Pin posts (max 3 per author) and chats (max 5 per member). Expand-only.
alter table public.posts add column if not exists pinned_at timestamptz;
create index if not exists posts_author_pinned_idx on public.posts (user_id, pinned_at desc) where pinned_at is not null;

alter table public.chat_room_members add column if not exists pinned_at timestamptz;
update public.chat_room_members set pinned_at = coalesce(pinned_at, now()) where is_pinned and pinned_at is null;

create or replace function public.enforce_post_pin_limit() returns trigger
language plpgsql as $$
begin
  if new.pinned_at is not null and (old.pinned_at is null) then
    if (select count(*) from public.posts
        where user_id = new.user_id and page_id is not distinct from new.page_id
          and pinned_at is not null and id <> new.id) >= 3 then
      raise exception 'You can pin up to 3 posts' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists posts_pin_limit_trg on public.posts;
create trigger posts_pin_limit_trg before update of pinned_at on public.posts
  for each row execute function public.enforce_post_pin_limit();

create or replace function public.enforce_chat_pin_limit() returns trigger
language plpgsql as $$
begin
  if new.is_pinned and not coalesce(old.is_pinned, false) then
    if (select count(*) from public.chat_room_members
        where user_id = new.user_id and is_pinned and id <> new.id) >= 5 then
      raise exception 'You can pin up to 5 chats' using errcode = '23514';
    end if;
    new.pinned_at := coalesce(new.pinned_at, now());
  elsif not new.is_pinned then
    new.pinned_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists chat_pin_limit_trg on public.chat_room_members;
create trigger chat_pin_limit_trg before update of is_pinned on public.chat_room_members
  for each row execute function public.enforce_chat_pin_limit();
