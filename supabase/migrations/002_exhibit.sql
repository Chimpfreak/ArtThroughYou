create extension if not exists pgcrypto;

create table if not exists public.exhibit_artworks (
  id uuid primary key default gen_random_uuid(),
  session_id text not null unique check (char_length(session_id) between 4 and 120),
  manage_token text not null check (char_length(manage_token) between 8 and 160),
  visitor_name text not null check (char_length(visitor_name) between 1 and 40),
  era_id integer not null check (era_id between 1 and 5),
  era_name text not null check (char_length(era_name) <= 120),
  era_period text not null check (char_length(era_period) <= 120),
  persona_title text not null check (char_length(persona_title) <= 120),
  goal_title text not null check (char_length(goal_title) <= 160),
  goal_phrase text not null check (char_length(goal_phrase) <= 160),
  core_quality text not null check (char_length(core_quality) <= 80),
  explanation text not null check (char_length(explanation) <= 2000),
  image_url text not null,
  image_source text not null default 'ai' check (image_source in ('ai', 'demo', 'unavailable')),
  chapter_art jsonb not null default '[]'::jsonb,
  approved boolean not null default true check (approved = true),
  approved_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists exhibit_artworks_approved_at_idx
  on public.exhibit_artworks (approved_at desc);

create index if not exists exhibit_artworks_era_idx
  on public.exhibit_artworks (era_id, approved_at desc);

-- Enable Row Level Security so public browser/anon keys cannot bypass /api/exhibit.
-- The Next.js server uses SUPABASE_SECRET_KEY (sb_secret_...) or SUPABASE_SERVICE_ROLE_KEY,
-- which runs as service_role (BYPASSRLS) while enforcing per-session manage_token checks server-side.
alter table public.exhibit_artworks enable row level security;
grant all on table public.exhibit_artworks to service_role;

-- Public Storage bucket for Exhibit artwork files (also auto-created by the server on first upload).
-- Storing binary JPEGs in Storage keeps Postgres under ~2 MB and responses well under Vercel's 4.5 MB cap at 500+ exhibits.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exhibit-artworks',
  'exhibit-artworks',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;
