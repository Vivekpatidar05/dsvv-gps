-- =============================================================================
-- DSVV GPS — database schema
-- Single source of truth for the Supabase (PostgreSQL) database.
--
-- HOW TO RUN
--   Supabase dashboard -> SQL Editor -> New query -> paste this whole file
--   -> Run. It is safe to run more than once: every statement is guarded with
--   IF NOT EXISTS or DROP ... IF EXISTS, so re-running will not destroy data.
--
-- AFTER RUNNING
--   1. Authentication -> Sign In / Providers -> turn OFF "Allow new users to
--      sign up". Admin accounts are created by hand under Authentication ->
--      Users.
--   2. Add each of those accounts to the `admins` table — section 4 below
--      shows the one-line insert.
--
--   Both steps matter, and neither is load-bearing on its own. The first stops
--   a stranger getting an account at all. The second means an account is worth
--   nothing without a second, deliberate action, so if the sign-up setting is
--   ever flipped back on the database is still not open to whoever finds the
--   anon key inside the APK.
-- =============================================================================


-- gen_random_uuid() is built into PostgreSQL 13+, but enabling pgcrypto keeps
-- this file portable to older instances. Harmless if already enabled.
create extension if not exists pgcrypto;


-- =============================================================================
-- 1. TABLES
-- =============================================================================

-- Buildings: hostels, academic blocks, admin offices, sports facilities
create table if not exists buildings (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,              -- 'chaitanya-bhawan' — used in QR deep links
  name text not null,
  name_hi text,                           -- Hindi name, shown when Hindi is chosen
  category text not null,                 -- academic | hostel | temple | admin | sports | facility
  short_desc text,                        -- one line shown on the map card
  short_desc_hi text,
  description text,                       -- full text, spoken by the audio guide
  description_hi text,                    -- Hindi narration script
  latitude double precision not null,
  longitude double precision not null,
  floor_count int,
  capacity text,
  capacity_hi text,
  opens_at time,
  closes_at time,
  contact text,
  email text,
  website_url text,
  in_charge text,                         -- head, warden or in-charge
  in_charge_hi text,
  departments text[] default '{}',        -- departments housed here
  departments_hi text[] default '{}',     -- paired with departments by position
  facilities text[] default '{}',         -- amenity keys; see FACILITIES in the apps
  landmark text,                          -- 'behind the Gayatri temple'
  landmark_hi text,
  nearest_gate text,
  nearest_gate_hi text,
  entry_rule text                         -- open | permission | residents
    check (entry_rule is null or entry_rule in ('open', 'permission', 'residents')),
  closed_on text[] default '{}',          -- weekday keys: sun mon tue wed thu fri sat
  floor_guide jsonb default '[]'::jsonb   -- [{ floor, use, floor_hi, use_hi }, ...]
    check (jsonb_typeof(floor_guide) = 'array'),
  established_year int
    check (established_year is null
           or established_year between 1800 and extract(year from now())::int + 1),
  alt_names text[] default '{}',          -- also matched by search
  photos text[] default '{}',             -- Supabase Storage public URLs
  cover_photo text,
  video_url text,
  panorama_url text,                      -- 360 image for virtual tour
  is_accessible boolean default false,    -- wheelchair accessible route exists
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Tourist / heritage sites: temples, research centres, gardens
create table if not exists tourist_spots (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  name_hi text,
  category text not null,                 -- temple | heritage | garden | research
  short_desc text,
  short_desc_hi text,
  description text,
  description_hi text,
  spiritual_significance text,
  spiritual_significance_hi text,
  historical_period text,
  historical_period_hi text,
  best_visit_time text,
  best_visit_time_hi text,
  dress_code text,
  dress_code_hi text,
  photography_allowed boolean default true,
  latitude double precision not null,
  longitude double precision not null,
  photos text[] default '{}',
  cover_photo text,
  panorama_url text,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Photography spots feature
create table if not exists photo_spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_hi text,
  description text,
  description_hi text,
  best_time text,                         -- 'Golden hour', 'Sunrise'
  best_time_hi text,
  latitude double precision not null,
  longitude double precision not null,
  sample_photos text[] default '{}',
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Anonymous visitor check-ins (main gate QR)
create table if not exists visitor_checkins (
  id uuid primary key default gen_random_uuid(),
  gate text default 'main',
  checked_in_at timestamptz default now()
);

-- Anonymous building view events -> powers the crowd heat map
create table if not exists building_views (
  id uuid primary key default gen_random_uuid(),
  building_id uuid references buildings(id) on delete cascade,
  viewed_at timestamptz default now()
);


-- =============================================================================
-- 2. INDEXES
--
-- buildings.slug and tourist_spots.slug are already indexed by their UNIQUE
-- constraint. These cover the queries the dashboard actually runs: filtering
-- the list pages, and the analytics roll-ups over the two event tables, which
-- are the only tables that grow without bound.
-- =============================================================================

create index if not exists buildings_category_idx on buildings (category);
create index if not exists buildings_is_active_idx on buildings (is_active);
create index if not exists tourist_spots_category_idx on tourist_spots (category);
create index if not exists tourist_spots_is_active_idx on tourist_spots (is_active);
create index if not exists photo_spots_is_active_idx on photo_spots (is_active);

create index if not exists building_views_building_id_idx on building_views (building_id);
create index if not exists building_views_viewed_at_idx on building_views (viewed_at desc);
create index if not exists visitor_checkins_checked_in_at_idx
  on visitor_checkins (checked_in_at desc);


-- =============================================================================
-- 3. KEEP updated_at HONEST
--
-- `default now()` only fires on INSERT. Without this trigger the "Last updated"
-- column on the buildings list would show the creation date forever.
-- =============================================================================

create or replace function set_updated_at()
returns trigger
language plpgsql
-- Empty search_path so the function cannot be hijacked by a shadowed name.
-- pg_catalog (where now() lives) is always searched implicitly.
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists buildings_set_updated_at on buildings;
create trigger buildings_set_updated_at
  before update on buildings
  for each row execute function set_updated_at();

drop trigger if exists tourist_spots_set_updated_at on tourist_spots;
create trigger tourist_spots_set_updated_at
  before update on tourist_spots
  for each row execute function set_updated_at();


-- =============================================================================
-- 3b. WHO IS AN ADMIN
--
-- Signing in is not the same as being allowed to write. Every "Admins ..."
-- policy in the next section asks is_admin(), which is true only for accounts
-- listed in this table — so authorisation is a row somebody deliberately
-- added, not a setting in the Supabase dashboard that nothing in this file can
-- see.
--
-- To grant access after creating the user under Authentication -> Users:
--
--     insert into admins (user_id, email)
--     select id, email from auth.users where email = 'admin@dsvv.ac.in';
--
-- The seed below covers every account that already exists, so running this
-- file on a live project never locks out whoever is using it today.
-- =============================================================================

create table if not exists admins (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  email    text,                          -- copied for readability in the editor
  added_at timestamptz default now()
);

insert into admins (user_id, email)
select id, email from auth.users
on conflict (user_id) do nothing;

alter table admins enable row level security;

-- security definer so the check can read `admins` regardless of the policy
-- below — otherwise the lookup would be filtered by the very policy it is
-- being used to evaluate, and every admin would look like a stranger.
-- Empty search_path for the same reason as set_updated_at() above.
create or replace function is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins where user_id = (select auth.uid())
  );
$$;

-- Deliberately the only policy on this table: with no insert, update or delete
-- policy the admin list cannot be edited through the API at all, only from the
-- SQL editor, which runs as the table owner and bypasses RLS.
drop policy if exists "Admins read the admin list" on admins;
create policy "Admins read the admin list"
  on admins for select
  to authenticated
  using (is_admin());


-- =============================================================================
-- 4. ROW LEVEL SECURITY
--
-- Once RLS is enabled a table denies everything by default; each policy below
-- adds back one narrow permission. Two roles matter:
--
--   anon           the mobile app and any unauthenticated visitor
--   authenticated  a signed-in admin (accounts created by hand — see the note
--                  at the top of this file)
--
-- Content tables: anon may READ ONLY rows marked is_active, so unfinished
-- entries never reach visitors. Admins see everything, including the inactive
-- rows they need in order to re-publish them.
--
-- Event tables: anon may INSERT and nothing else — it cannot read back, edit
-- or delete analytics. Only admins can read them.
-- =============================================================================

alter table buildings        enable row level security;
alter table tourist_spots    enable row level security;
alter table photo_spots      enable row level security;
alter table visitor_checkins enable row level security;
alter table building_views   enable row level security;


-- ---------------------------------------------------------------- buildings
drop policy if exists "Public reads active buildings" on buildings;
create policy "Public reads active buildings"
  on buildings for select
  to anon
  using (is_active = true);

drop policy if exists "Admins read all buildings" on buildings;
create policy "Admins read all buildings"
  on buildings for select
  to authenticated
  using (is_admin());

drop policy if exists "Admins insert buildings" on buildings;
create policy "Admins insert buildings"
  on buildings for insert
  to authenticated
  with check (is_admin());

drop policy if exists "Admins update buildings" on buildings;
create policy "Admins update buildings"
  on buildings for update
  to authenticated
  using (is_admin())
  with check (is_admin());

drop policy if exists "Admins delete buildings" on buildings;
create policy "Admins delete buildings"
  on buildings for delete
  to authenticated
  using (is_admin());


-- ------------------------------------------------------------ tourist_spots
drop policy if exists "Public reads active tourist spots" on tourist_spots;
create policy "Public reads active tourist spots"
  on tourist_spots for select
  to anon
  using (is_active = true);

drop policy if exists "Admins read all tourist spots" on tourist_spots;
create policy "Admins read all tourist spots"
  on tourist_spots for select
  to authenticated
  using (is_admin());

drop policy if exists "Admins insert tourist spots" on tourist_spots;
create policy "Admins insert tourist spots"
  on tourist_spots for insert
  to authenticated
  with check (is_admin());

drop policy if exists "Admins update tourist spots" on tourist_spots;
create policy "Admins update tourist spots"
  on tourist_spots for update
  to authenticated
  using (is_admin())
  with check (is_admin());

drop policy if exists "Admins delete tourist spots" on tourist_spots;
create policy "Admins delete tourist spots"
  on tourist_spots for delete
  to authenticated
  using (is_admin());


-- -------------------------------------------------------------- photo_spots
drop policy if exists "Public reads active photo spots" on photo_spots;
create policy "Public reads active photo spots"
  on photo_spots for select
  to anon
  using (is_active = true);

drop policy if exists "Admins read all photo spots" on photo_spots;
create policy "Admins read all photo spots"
  on photo_spots for select
  to authenticated
  using (is_admin());

drop policy if exists "Admins insert photo spots" on photo_spots;
create policy "Admins insert photo spots"
  on photo_spots for insert
  to authenticated
  with check (is_admin());

drop policy if exists "Admins update photo spots" on photo_spots;
create policy "Admins update photo spots"
  on photo_spots for update
  to authenticated
  using (is_admin())
  with check (is_admin());

drop policy if exists "Admins delete photo spots" on photo_spots;
create policy "Admins delete photo spots"
  on photo_spots for delete
  to authenticated
  using (is_admin());


-- --------------------------------------------------------- visitor_checkins
-- Write-only for the public: a visitor scans the gate QR and a row appears.
-- No read policy for anon, so nobody can count or scrape campus footfall.
drop policy if exists "Public records a check-in" on visitor_checkins;
create policy "Public records a check-in"
  on visitor_checkins for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Admins read check-ins" on visitor_checkins;
create policy "Admins read check-ins"
  on visitor_checkins for select
  to authenticated
  using (is_admin());

drop policy if exists "Admins delete check-ins" on visitor_checkins;
create policy "Admins delete check-ins"
  on visitor_checkins for delete
  to authenticated
  using (is_admin());


-- ----------------------------------------------------------- building_views
drop policy if exists "Public records a building view" on building_views;
create policy "Public records a building view"
  on building_views for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Admins read building views" on building_views;
create policy "Admins read building views"
  on building_views for select
  to authenticated
  using (is_admin());

drop policy if exists "Admins delete building views" on building_views;
create policy "Admins delete building views"
  on building_views for delete
  to authenticated
  using (is_admin());


-- =============================================================================
-- 5. MEDIA STORAGE
--
-- Building photos, panoramas and photo-spot samples live in one Supabase
-- Storage bucket. The `photos` / `cover_photo` / `panorama_url` columns above
-- store the public CDN URLs of objects in this bucket.
--
-- public = true means anyone can READ a file by its URL, which the mobile app
-- needs with no login. Writing is a different matter — the policies below
-- restrict every upload, overwrite and delete to a signed-in admin.
--
-- The dashboard compresses images to WebP in the browser before uploading, so
-- the 10 MB ceiling here is a backstop against a stray file, not the norm
-- (a compressed building photo is around 200 KB).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  10485760,                              -- 10 MB
  array['image/webp', 'image/jpeg', 'image/png', 'image/avif']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Row level security is already enabled on storage.objects by Supabase.

drop policy if exists "Public reads media" on storage.objects;
create policy "Public reads media"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'media');

drop policy if exists "Admins upload media" on storage.objects;
create policy "Admins upload media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'media' and is_admin());

drop policy if exists "Admins update media" on storage.objects;
create policy "Admins update media"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'media' and is_admin())
  with check (bucket_id = 'media' and is_admin());

drop policy if exists "Admins delete media" on storage.objects;
create policy "Admins delete media"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'media' and is_admin());


-- =============================================================================
-- 6. ANALYTICS
--
-- The dashboard's "most viewed buildings" chart needs a count per building.
-- Doing that in the browser would mean downloading every row of
-- building_views, which grows without bound — one row per scan, forever. So
-- Postgres aggregates it and sends back ten rows.
--
-- security_invoker = on makes the view run with the permissions of whoever
-- queries it, rather than its owner. Without it a view is a hole straight
-- through row level security: anon has no SELECT policy on building_views, but
-- would be able to read the counts anyway.
-- =============================================================================

create or replace view building_view_counts
with (security_invoker = on) as
select
  b.id       as building_id,
  b.name,
  b.category,
  b.is_active,
  count(v.id) as view_count
from buildings b
left join building_views v on v.building_id = b.id
group by b.id, b.name, b.category, b.is_active;


-- -----------------------------------------------------------------------------
-- Analytics functions, for the /analytics page.
--
-- These aggregate in Postgres and return a handful of rows. Doing the same in
-- the browser would mean downloading every event row: at a few thousand
-- visitors a month, building_views alone is tens of thousands of rows, which
-- would spend a large share of the 5 GB monthly egress on a single page load.
--
-- TIMEZONE. Postgres stores timestamptz in UTC and would bucket by UTC days
-- and hours. Haridwar is UTC+5:30, so a 5 am aarti check-in would be counted
-- at 23:30 the *previous* day, making "peak hours" meaningless. Every bucket
-- below converts to Asia/Kolkata first.
--
-- security invoker keeps row level security applied — an anonymous caller
-- has no SELECT policy on the event tables and gets nothing back.
-- -----------------------------------------------------------------------------

drop function if exists checkins_by_day(timestamptz, timestamptz);
create or replace function checkins_by_day(from_ts timestamptz, to_ts timestamptz)
returns table (day date, checkins bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (c.checked_in_at at time zone 'Asia/Kolkata')::date,
    count(*)
  from public.visitor_checkins c
  where c.checked_in_at >= from_ts
    and c.checked_in_at < to_ts
  group by 1
  order by 1
$$;

drop function if exists checkins_by_hour(timestamptz, timestamptz);
create or replace function checkins_by_hour(from_ts timestamptz, to_ts timestamptz)
returns table (hour int, checkins bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    extract(hour from c.checked_in_at at time zone 'Asia/Kolkata')::int,
    count(*)
  from public.visitor_checkins c
  where c.checked_in_at >= from_ts
    and c.checked_in_at < to_ts
  group by 1
  order by 1
$$;

drop function if exists building_views_between(timestamptz, timestamptz);
create or replace function building_views_between(from_ts timestamptz, to_ts timestamptz)
returns table (building_id uuid, name text, category text, view_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    b.id,
    b.name,
    b.category,
    count(v.id)
  from public.buildings b
  join public.building_views v on v.building_id = b.id
  where v.viewed_at >= from_ts
    and v.viewed_at < to_ts
  group by b.id, b.name, b.category
  order by count(v.id) desc
  limit 10
$$;



-- =============================================================================
-- 7. CAMPUS PATH NETWORK
--
-- OpenStreetMap has no footpaths inside DSVV — a survey of 700 m around the
-- campus centre returned 129 ways, every one of them a road. Mapbox walking
-- directions are built on that data, so it routes a visitor out to Shantikunj
-- Road and back: 1.7 km to cross a courtyard.
--
-- These tables hold the campus's own path network. The app builds a routing
-- graph from them on the phone, so walking directions inside the campus need
-- no API call, cost no quota, and work with no signal.
--
-- Geometry is a JSON array of [longitude, latitude] pairs rather than PostGIS.
-- All the geometry work happens on the phone, nothing here queries spatially,
-- and jsonb keeps this file runnable on any PostgreSQL without an extension.
-- =============================================================================

create table if not exists campus_paths (
  id uuid primary key default gen_random_uuid(),
  name text,                              -- 'Main gate to Chaitanya Bhawan'
  points jsonb not null,                  -- [[lng,lat], [lng,lat], ...]
  is_accessible boolean default true,     -- step-free: no stairs or kerbs
  is_lit boolean default true,            -- lit after dark
  surface text,                           -- paved | unpaved | steps
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists campus_paths_is_active_idx on campus_paths (is_active);

drop trigger if exists campus_paths_set_updated_at on campus_paths;
create trigger campus_paths_set_updated_at
  before update on campus_paths
  for each row execute function set_updated_at();

-- Raw GPS traces recorded by walking the campus with the mobile app.
--
-- Separate from campus_paths on purpose: a recording is a proposal. The phone
-- app is anonymous, so letting it write directly to the live network would let
-- anyone reshape campus navigation. An admin reviews a trace and publishes it
-- as a path — the same shape as visitor_checkins, which anon may insert into
-- and never read back.
create table if not exists path_recordings (
  id uuid primary key default gen_random_uuid(),
  label text,                             -- what the walker called it
  points jsonb not null,
  distance_metres double precision,
  recorded_at timestamptz default now()
);

create index if not exists path_recordings_recorded_at_idx
  on path_recordings (recorded_at desc);

alter table campus_paths     enable row level security;
alter table path_recordings  enable row level security;

drop policy if exists "Public reads active paths" on campus_paths;
create policy "Public reads active paths"
  on campus_paths for select
  to anon
  using (is_active = true);

drop policy if exists "Admins read all paths" on campus_paths;
create policy "Admins read all paths"
  on campus_paths for select to authenticated using (is_admin());

drop policy if exists "Admins insert paths" on campus_paths;
create policy "Admins insert paths"
  on campus_paths for insert to authenticated with check (is_admin());

drop policy if exists "Admins update paths" on campus_paths;
create policy "Admins update paths"
  on campus_paths for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete paths" on campus_paths;
create policy "Admins delete paths"
  on campus_paths for delete to authenticated using (is_admin());

-- Write-only for the field recorder; only admins can read or clear them.
drop policy if exists "Public submits a recording" on path_recordings;
create policy "Public submits a recording"
  on path_recordings for insert to anon, authenticated with check (true);

drop policy if exists "Admins read recordings" on path_recordings;
create policy "Admins read recordings"
  on path_recordings for select to authenticated using (is_admin());

drop policy if exists "Admins delete recordings" on path_recordings;
create policy "Admins delete recordings"
  on path_recordings for delete to authenticated using (is_admin());


-- =============================================================================
-- 8. HELP POINTS
--
-- What the app's Help screen offers someone lost or in trouble: gates, help
-- desks, security, medical rooms, and water, toilets, parking and ATMs that do
-- not belong to any building (those inside a building live in
-- buildings.facilities). A point can be walked to, called, or both.
--
-- Phone numbers are DSVV's to supply; the app shows only what is entered here,
-- next to India's national emergency numbers. Added by migration 0006.
-- =============================================================================

create table if not exists help_points (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                     -- gate | help_desk | security | medical |
                                          -- drinking_water | toilets | parking | atm
  name text not null,                     -- 'Main gate', 'Security control room'
  name_hi text,
  phone text                              -- dialled exactly as written
    check (phone is null or phone ~ '^\+?[0-9][0-9 -]{2,19}$'),
  hours text,                             -- 'Open 24 hours', '9 am – 5 pm'
  hours_hi text,
  note text,                              -- how to find it: 'Left of the main gate'
  note_hi text,
  latitude double precision,
  longitude double precision,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  -- A pin is both coordinates or neither.
  constraint help_points_whole_location
    check ((latitude is null) = (longitude is null)),
  -- A help point nobody can call and nobody can find helps nobody.
  constraint help_points_reachable
    check (phone is not null or latitude is not null)
);

create index if not exists help_points_is_active_idx on help_points (is_active);

drop trigger if exists help_points_set_updated_at on help_points;
create trigger help_points_set_updated_at
  before update on help_points
  for each row execute function set_updated_at();

alter table help_points enable row level security;

drop policy if exists "Public reads active help points" on help_points;
create policy "Public reads active help points"
  on help_points for select
  to anon
  using (is_active = true);

drop policy if exists "Admins read all help points" on help_points;
create policy "Admins read all help points"
  on help_points for select to authenticated using (is_admin());

drop policy if exists "Admins insert help points" on help_points;
create policy "Admins insert help points"
  on help_points for insert to authenticated with check (is_admin());

drop policy if exists "Admins update help points" on help_points;
create policy "Admins update help points"
  on help_points for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete help points" on help_points;
create policy "Admins delete help points"
  on help_points for delete to authenticated using (is_admin());


-- =============================================================================
-- 9. VERIFY
--
-- Run these after the script to confirm the security is actually on. Every row
-- of the first query must show rowsecurity = true.
-- =============================================================================

-- select tablename, rowsecurity
--   from pg_tables
--  where schemaname = 'public'
--  order by tablename;

-- select tablename, policyname, roles, cmd
--   from pg_policies
--  where schemaname = 'public'
--  order by tablename, policyname;

-- The media bucket exists and is public:
-- select id, public, file_size_limit from storage.buckets where id = 'media';

-- The analytics view answers (zero rows until buildings exist — that is fine):
-- select * from building_view_counts order by view_count desc limit 10;
