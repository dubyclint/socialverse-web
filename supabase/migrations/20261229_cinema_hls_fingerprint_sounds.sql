-- Movies & Music follow-ups: adaptive HLS renditions (original file kept as fallback),
-- audio fingerprint matching for copyright review, and reusing a music video's sound in posts.
alter table media_titles add column if not exists hls_status text not null default 'pending'
  check (hls_status in ('pending', 'processing', 'ready', 'failed', 'skipped'));
alter table media_titles add column if not exists hls_path text;
alter table media_titles add column if not exists hls_error text;
alter table media_titles add column if not exists fingerprint integer[];
alter table media_titles add column if not exists fingerprint_duration integer;
-- { checked_at, catalog: [{ id, title, score }], acoustid: [{ title, artist, score }] | null, acoustid_status }
alter table media_titles add column if not exists copyright_match jsonb;
alter table media_titles add column if not exists allow_sound_reuse boolean not null default false;
-- First 60 s of a music video's audio (AAC), the only part other posts can clip from.
alter table media_titles add column if not exists sound_path text;
create index if not exists media_titles_hls_queue_idx on media_titles (created_at) where hls_status in ('pending', 'processing');
create index if not exists media_titles_sounds_idx on media_titles (published_at desc) where kind = 'music' and allow_sound_reuse and status = 'published';

alter table public.posts add column if not exists sound_title_id uuid references media_titles(id) on delete set null;
create index if not exists posts_sound_title_idx on public.posts (sound_title_id) where sound_title_id is not null;
