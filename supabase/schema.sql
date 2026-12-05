-- One row per club account. A user with a clubs row is a club, any other signed-up user is a student.
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null constraint clubs_name_not_blank check (char_length(trim(name)) > 0),
  draft_description text not null default '',
  published_description text not null default '',
  draft_images text[] not null default '{}',
  published_images text[] not null default '{}',
  application_url text,
  application_status text not null default 'not_accepting'
    check (application_status in ('accepting', 'not_accepting')),
  status_reason text
    check (status_reason is null or char_length(status_reason) <= 100),
  logo_url text
);

-- Events on a club's timeline. Students see them sorted by date.
create table if not exists public.club_events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  name text not null constraint club_events_name_not_blank check (char_length(trim(name)) > 0),
  event_date date not null,
  description text not null default ''
    constraint club_events_description_length check (char_length(description) <= 200),
  created_at timestamptz not null default now()
);

alter table public.club_events drop constraint if exists club_events_name_length;
alter table public.club_events
  add constraint club_events_name_length check (char_length(name) <= 80);

create index if not exists club_events_club_date
  on public.club_events (club_id, event_date);

alter table public.club_events enable row level security;

-- Open recruitment positions shown under a club's "Open Positions" tab.
create table if not exists public.club_positions (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  title text not null constraint club_positions_title_not_blank check (char_length(trim(title)) > 0),
  description text not null constraint club_positions_description_not_blank check (char_length(trim(description)) > 0),
  requirements text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists club_positions_club
  on public.club_positions (club_id, created_at);

alter table public.club_positions enable row level security;

-- Checks club names are unique (ignoring case)
create unique index if not exists clubs_name_unique
  on public.clubs (lower(trim(name)));

-- Block direct browser access. Only the Express server (secret key) can use it.
alter table public.clubs enable row level security;

--SH7, made so a club can have any number of links, each tagged with one type.
create table if not exists public.club_links (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  type text not null
    check (type in ('website', 'instagram', 'linkedin', 'discord', 'slack')),
  url text not null check (url ~* '^https?://'),
  created_at timestamptz not null default now(),
  unique (club_id, url)
);

create index if not exists club_links_club_id_idx on public.club_links (club_id);

alter table public.club_links enable row level security;

-- Saved clubs: one row per (student, club) pair.
-- The composite primary key keeps a student from saving the same club twice.
create table if not exists public.saved_clubs (
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, club_id)
);

alter table public.saved_clubs enable row level security;

-- MH8: Storage buckets for club description images.
-- Draft images are private; published images are publicly accessible.
-- Both buckets accept JPG and PNG images up to 5 MB.

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values
  (
    'club-drafts',
    'club-drafts',
    false,
    5242880,
    array['image/jpeg', 'image/png']
  ),
  (
    'club-images',
    'club-images',
    true,
    5242880,
    array['image/jpeg', 'image/png']
  )
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- SH6: url for logo picture --
alter table public.clubs add column if not exists logo_url text;

-- XSS hardening: the Apply button's link must be a web link, even when it is
-- written outside the API (e.g. in the dashboard). club_links.url has the same check.
-- Dropped and re-added so this file can be run again safely.
alter table public.clubs drop constraint if exists clubs_application_url_http;
alter table public.clubs add constraint clubs_application_url_http
  check (application_url is null or application_url ~* '^https?://');

-- SH6: Storage bucket for club logos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-logos', 'club-logos', true, 2097152, array['image/png', 'image/jpeg']) -- 2097152 is 2MB (2*1024*1024) which is the file limit size we chose--
on conflict (id) do nothing;


-- SH5: per-student notification settings. A student with no row gets the
-- defaults, so deadline notifications are on until they turn them off.
create table if not exists public.student_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  deadline_notifications boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.student_settings enable row level security;


-- NH1: Categorical Search for Students
-- Table for club categories
create table if not exists public.categories (
  id serial primary key,
  name text not null unique
);
alter table public.categories enable row level security;

-- Relational table for storing which clubs have what categories
create table if not exists public.club_categories (
  club_id uuid not null references public.clubs (id) on delete cascade,
  category_id int not null references public.categories (id) on delete cascade,
  primary key (club_id, category_id)
);
create index if not exists club_categories_category_id_idx
  on public.club_categories (category_id);
alter table public.club_categories enable row level security;

-- Enforce 3-category limit
create or replace function public.enforce_max_club_categories()
returns trigger
language plpgsql as $$
begin
  if (select count (*) from public.club_categories where club_id = new.club_id) >= 3 then
    raise exception 'A club can have at most 3 categories';
  end if;
  return new;
end $$;

drop trigger if exists max_club_categories on public.club_categories;
create trigger max_club_categories before insert on public.club_categories
  for each row execute function public.enforce_max_club_categories();

-- Seed the category list into database
insert into public.categories (name) values
  ('Academic'), ('Pre-professional'), ('Engineering & Tech'), ('Business & Finance'),
  ('Arts & Design'), ('Performing Arts'), ('Cultural & Identity'), ('Service & Volunteering'),
  ('Sports & Recreation'), ('Environment & Sustainability'), ('Health & Pre-med'),
  ('Social'), ('Spiritual'), ('Politics & Advocacy')
on conflict (name) do nothing;
