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
  -- Footprint ring of [lng,lat] pairs and measured height, for the 3D campus
  -- and building shadows. Added by migration 0007.
  outline jsonb,
  height_metres double precision,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint buildings_outline_shape
    check (outline is null
           or (jsonb_typeof(outline) = 'array'
               and jsonb_array_length(outline) between 3 and 200)),
  constraint buildings_height_range
    check (height_metres is null or height_metres between 1 and 150)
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
  -- Compass direction the camera points, 0 = north; lets the app tell when
  -- the sun is behind the photographer. Added by migration 0007.
  facing_degrees double precision,
  is_active boolean default true,
  created_at timestamptz default now(),
  constraint photo_spots_facing_range
    check (facing_degrees is null or (facing_degrees >= 0 and facing_degrees < 360))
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
  is_covered boolean default false,       -- roofed: keeps off sun and rain (0007)
  is_tree_lined boolean default false,    -- shaded by trees for most of the day (0007)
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
-- 9. INDOOR MAPS  (migration 0007)
--
-- A floor plan is an image pinned to the map by its four corners, so the app
-- can lay it over the satellite view at the right place, size and angle. Rooms,
-- stairs, lifts and entrances are points on a floor; corridors are lines, drawn
-- the same way as campus paths and joined the same way — where they touch.
--
-- Floors are numbered as the building numbers them: 0 is the ground floor,
-- 1 the first, -1 a basement.
-- =============================================================================

create table if not exists floor_plans (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  floor int not null check (floor between -5 and 100),
  image_url text not null,                -- Supabase Storage public URL
  -- [[lng,lat] top-left, top-right, bottom-right, bottom-left] of the image.
  -- Null until someone has lined the plan up on the dashboard; the app shows
  -- only plans that have been.
  corners jsonb
    check (corners is null
           or (jsonb_typeof(corners) = 'array' and jsonb_array_length(corners) = 4)),
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (building_id, floor)
);

create table if not exists indoor_paths (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  floor int not null check (floor between -5 and 100),
  points jsonb not null                   -- [[lng,lat], ...] along the corridor
    check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) between 2 and 500),
  is_accessible boolean default true,     -- false for a corridor with steps in it
  created_at timestamptz default now()
);

create table if not exists indoor_places (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  kind text not null
    check (kind in ('room', 'office', 'lab', 'classroom', 'hall', 'library',
                    'toilet', 'water', 'entrance', 'stairs', 'lift', 'ramp')),
  name text,                              -- 'Room 204', 'Registrar's office'
  name_hi text,
  floor int not null check (floor between -5 and 100),
  -- Stairs, lifts and ramps join floors: they serve every floor from `floor`
  -- up to `top_floor`. Empty for everything else.
  top_floor int,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  -- An entrance with steps, or a room reachable only up a step, is not
  -- step-free. Lifts and ramps are; stairs never are, whatever this says.
  is_accessible boolean default true,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint indoor_places_floor_span
    check (top_floor is null or top_floor >= floor),
  -- A room nobody can name is a room nobody can search for.
  constraint indoor_places_named
    check (name is not null
           or kind in ('entrance', 'stairs', 'lift', 'ramp', 'toilet', 'water'))
);

create index if not exists floor_plans_building_idx on floor_plans (building_id);
create index if not exists indoor_paths_building_idx on indoor_paths (building_id, floor);
create index if not exists indoor_places_building_idx on indoor_places (building_id, floor);

drop trigger if exists floor_plans_set_updated_at on floor_plans;
create trigger floor_plans_set_updated_at
  before update on floor_plans
  for each row execute function set_updated_at();

drop trigger if exists indoor_places_set_updated_at on indoor_places;
create trigger indoor_places_set_updated_at
  before update on indoor_places
  for each row execute function set_updated_at();

alter table floor_plans   enable row level security;
alter table indoor_paths  enable row level security;
alter table indoor_places enable row level security;

drop policy if exists "Public reads active floor plans" on floor_plans;
create policy "Public reads active floor plans"
  on floor_plans for select to anon using (is_active = true);

drop policy if exists "Admins read floor plans" on floor_plans;
create policy "Admins read floor plans"
  on floor_plans for select to authenticated using (is_admin());

drop policy if exists "Admins insert floor plans" on floor_plans;
create policy "Admins insert floor plans"
  on floor_plans for insert to authenticated with check (is_admin());

drop policy if exists "Admins update floor plans" on floor_plans;
create policy "Admins update floor plans"
  on floor_plans for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete floor plans" on floor_plans;
create policy "Admins delete floor plans"
  on floor_plans for delete to authenticated using (is_admin());

-- Corridors have no draft state of their own; a building's indoor map is
-- hidden or shown through its floor plans and places.
drop policy if exists "Public reads corridors" on indoor_paths;
create policy "Public reads corridors"
  on indoor_paths for select to anon using (true);

drop policy if exists "Admins read corridors" on indoor_paths;
create policy "Admins read corridors"
  on indoor_paths for select to authenticated using (is_admin());

drop policy if exists "Admins insert corridors" on indoor_paths;
create policy "Admins insert corridors"
  on indoor_paths for insert to authenticated with check (is_admin());

drop policy if exists "Admins update corridors" on indoor_paths;
create policy "Admins update corridors"
  on indoor_paths for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete corridors" on indoor_paths;
create policy "Admins delete corridors"
  on indoor_paths for delete to authenticated using (is_admin());

drop policy if exists "Public reads active indoor places" on indoor_places;
create policy "Public reads active indoor places"
  on indoor_places for select to anon using (is_active = true);

drop policy if exists "Admins read indoor places" on indoor_places;
create policy "Admins read indoor places"
  on indoor_places for select to authenticated using (is_admin());

drop policy if exists "Admins insert indoor places" on indoor_places;
create policy "Admins insert indoor places"
  on indoor_places for insert to authenticated with check (is_admin());

drop policy if exists "Admins update indoor places" on indoor_places;
create policy "Admins update indoor places"
  on indoor_places for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete indoor places" on indoor_places;
create policy "Admins delete indoor places"
  on indoor_places for delete to authenticated using (is_admin());


-- =============================================================================
-- 10. LEARNING FROM VISITS  (migration 0007)
--
-- One row each time a visitor opens a place, arrives at it, or leaves after
-- staying a while. visit_id is a random number the phone makes up and replaces
-- after three hours without use, so it joins the events of one visit and
-- nothing else: not a person, not a phone, not a second visit.
-- =============================================================================

create table if not exists place_events (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null,
  place_id uuid not null,                 -- a building, tourist spot or photo spot
  place_kind text not null check (place_kind in ('building', 'spot', 'photo')),
  kind text not null check (kind in ('view', 'arrive', 'dwell')),
  minutes double precision                -- how long they stayed, for 'dwell' only
    check (minutes is null or (minutes > 0 and minutes <= 240)),
  happened_at timestamptz default now(),
  constraint place_events_dwell_minutes check ((kind = 'dwell') = (minutes is not null))
);

create index if not exists place_events_happened_at_idx on place_events (happened_at desc);
create index if not exists place_events_visit_idx on place_events (visit_id, happened_at);

alter table place_events enable row level security;

drop policy if exists "Public records a place event" on place_events;
create policy "Public records a place event"
  on place_events for insert to anon, authenticated with check (true);

drop policy if exists "Admins read place events" on place_events;
create policy "Admins read place events"
  on place_events for select to authenticated using (is_admin());

drop policy if exists "Admins delete place events" on place_events;
create policy "Admins delete place events"
  on place_events for delete to authenticated using (is_admin());

-- What the app learns from, as totals per place over the last 180 days.
--
-- security definer because the anon role cannot read place_events — that is
-- the point — yet every visitor's planner needs the totals. The function is
-- the whole of what anon can learn from the table, and a typical stay is
-- reported only once three stays stand behind it.
create or replace function place_learning()
returns table (
  place_id uuid,
  place_kind text,
  views bigint,
  arrivals bigint,
  dwell_count bigint,
  dwell_median double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.place_id,
    e.place_kind,
    count(*) filter (where e.kind = 'view'),
    count(*) filter (where e.kind = 'arrive'),
    count(*) filter (where e.kind = 'dwell'),
    case
      when count(*) filter (where e.kind = 'dwell') >= 3
        then percentile_cont(0.5) within group (order by e.minutes)
               filter (where e.kind = 'dwell')
    end
  from public.place_events e
  where e.happened_at > now() - interval '180 days'
  group by e.place_id, e.place_kind
$$;

-- Where people went next: consecutive places within one visit, at most three
-- hours apart. Pairs seen fewer than twice are left out, so no single visit's
-- route can be read back from the result.
create or replace function next_place_counts()
returns table (from_id uuid, to_id uuid, transitions bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with ordered as (
    select
      e.place_id,
      e.happened_at,
      lead(e.place_id) over (partition by e.visit_id order by e.happened_at, e.id) as next_id,
      lead(e.happened_at) over (partition by e.visit_id order by e.happened_at, e.id) as next_at
    from public.place_events e
    where e.kind in ('view', 'arrive')
      and e.happened_at > now() - interval '180 days'
  )
  select o.place_id, o.next_id, count(*)
  from ordered o
  where o.next_id is not null
    and o.next_id <> o.place_id
    and o.next_at - o.happened_at <= interval '3 hours'
  group by o.place_id, o.next_id
  having count(*) >= 2
$$;

grant execute on function place_learning() to anon, authenticated;
grant execute on function next_place_counts() to anon, authenticated;


-- =============================================================================
-- 11. WAYFINDING  (migration 0007)
--
-- Written by the navigation screen as a visitor walks a campus route:
--
--   junction   the visitor reached a junction on the route; `correct` says
--              whether they took the right branch. The point is the junction,
--              not the visitor.
--   reroute    they left the route and a new one was planned from here.
--   help       the Help screen was opened here, rounded to about 20 m.
--
-- destination_id is the place they were walking to, when known.
-- =============================================================================

create table if not exists wayfinding_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('junction', 'reroute', 'help')),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  correct boolean,
  destination_id uuid,
  happened_at timestamptz default now(),
  constraint wayfinding_junction_outcome check ((kind = 'junction') = (correct is not null))
);

create index if not exists wayfinding_events_happened_at_idx
  on wayfinding_events (happened_at desc);

alter table wayfinding_events enable row level security;

drop policy if exists "Public records a wayfinding event" on wayfinding_events;
create policy "Public records a wayfinding event"
  on wayfinding_events for insert to anon, authenticated with check (true);

drop policy if exists "Admins read wayfinding events" on wayfinding_events;
create policy "Admins read wayfinding events"
  on wayfinding_events for select to authenticated using (is_admin());

drop policy if exists "Admins delete wayfinding events" on wayfinding_events;
create policy "Admins delete wayfinding events"
  on wayfinding_events for delete to authenticated using (is_admin());

-- Signs put up because of what the dashboard showed, so it can measure whether
-- each one worked: wrong turns at that junction before the date, and after.
create table if not exists junction_signs (
  id uuid primary key default gen_random_uuid(),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  installed_on date not null,
  note text,
  created_at timestamptz default now()
);

alter table junction_signs enable row level security;

drop policy if exists "Admins read junction signs" on junction_signs;
create policy "Admins read junction signs"
  on junction_signs for select to authenticated using (is_admin());

drop policy if exists "Admins insert junction signs" on junction_signs;
create policy "Admins insert junction signs"
  on junction_signs for insert to authenticated with check (is_admin());

drop policy if exists "Admins update junction signs" on junction_signs;
create policy "Admins update junction signs"
  on junction_signs for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete junction signs" on junction_signs;
create policy "Admins delete junction signs"
  on junction_signs for delete to authenticated using (is_admin());

-- Junction outcomes, totalled in Postgres rather than downloaded row by row.
-- Junctions are grouped to about a metre; the dashboard merges the few that a
-- redrawn path moved slightly.
create or replace function junction_outcomes(from_ts timestamptz, to_ts timestamptz)
returns table (
  latitude double precision,
  longitude double precision,
  passes bigint,
  wrong bigint,
  top_destination uuid
)
language sql
stable
security invoker
set search_path = ''
as $$
  with junctions as (
    select
      round(w.latitude::numeric, 5)::double precision as lat,
      round(w.longitude::numeric, 5)::double precision as lng,
      w.correct,
      w.destination_id
    from public.wayfinding_events w
    where w.kind = 'junction'
      and w.happened_at >= from_ts
      and w.happened_at < to_ts
  )
  select
    j.lat,
    j.lng,
    count(*),
    count(*) filter (where not j.correct),
    (
      select k.destination_id
      from junctions k
      where k.lat = j.lat and k.lng = j.lng and not k.correct and k.destination_id is not null
      group by k.destination_id
      order by count(*) desc, k.destination_id
      limit 1
    )
  from junctions j
  group by j.lat, j.lng
$$;


-- =============================================================================
-- 12. WALKED PATHS  (migration 0007)
-- =============================================================================

-- The shape of a walk, from a visitor who switched on "Share my walks". The
-- phone has already cut off its first and last 100 m and thinned it to one
-- point every few metres. Nothing else is stored with it.
create table if not exists walk_traces (
  id uuid primary key default gen_random_uuid(),
  points jsonb not null
    check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) between 2 and 400),
  distance_metres double precision check (distance_metres is null or distance_metres >= 0),
  recorded_at timestamptz default now()
);

create index if not exists walk_traces_recorded_at_idx on walk_traces (recorded_at desc);

alter table walk_traces enable row level security;

drop policy if exists "Public shares a walk" on walk_traces;
create policy "Public shares a walk"
  on walk_traces for insert to anon, authenticated with check (true);

drop policy if exists "Admins read walks" on walk_traces;
create policy "Admins read walks"
  on walk_traces for select to authenticated using (is_admin());

drop policy if exists "Admins delete walks" on walk_traces;
create policy "Admins delete walks"
  on walk_traces for delete to authenticated using (is_admin());

-- Which mapped paths a guided walk used — a path and a date, no position.
-- This is how the dashboard notices a path nobody walks any more.
create table if not exists path_walks (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references campus_paths(id) on delete cascade,
  walked_at timestamptz default now()
);

create index if not exists path_walks_walked_at_idx on path_walks (walked_at desc);
create index if not exists path_walks_path_idx on path_walks (path_id, walked_at desc);

alter table path_walks enable row level security;

drop policy if exists "Public records a path walk" on path_walks;
create policy "Public records a path walk"
  on path_walks for insert to anon, authenticated with check (true);

drop policy if exists "Admins read path walks" on path_walks;
create policy "Admins read path walks"
  on path_walks for select to authenticated using (is_admin());

drop policy if exists "Admins delete path walks" on path_walks;
create policy "Admins delete path walks"
  on path_walks for delete to authenticated using (is_admin());

-- A suggested path an admin looked at and turned down — a shortcut across a
-- lawn that should stay a lawn — so it is not suggested again.
create table if not exists path_suggestion_dismissals (
  id uuid primary key default gen_random_uuid(),
  points jsonb not null check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) >= 2),
  dismissed_at timestamptz default now()
);

alter table path_suggestion_dismissals enable row level security;

drop policy if exists "Admins read dismissals" on path_suggestion_dismissals;
create policy "Admins read dismissals"
  on path_suggestion_dismissals for select to authenticated using (is_admin());

drop policy if exists "Admins insert dismissals" on path_suggestion_dismissals;
create policy "Admins insert dismissals"
  on path_suggestion_dismissals for insert to authenticated with check (is_admin());

drop policy if exists "Admins delete dismissals" on path_suggestion_dismissals;
create policy "Admins delete dismissals"
  on path_suggestion_dismissals for delete to authenticated using (is_admin());

-- How much each path is walked, for the "not walked lately" flag. The total
-- across all paths travels with every row so the dashboard can tell "nobody
-- walks this" from "nobody has used guided walks yet".
create or replace function path_walk_stats(since timestamptz)
returns table (path_id uuid, walks bigint, last_walked timestamptz, all_walks bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    count(w.id) filter (where w.walked_at >= since),
    max(w.walked_at),
    (select count(*) from public.path_walks a where a.walked_at >= since)
  from public.campus_paths p
  left join public.path_walks w on w.path_id = p.id
  group by p.id
$$;


-- =============================================================================
-- 13. FLOOD GUARDS  (migrations 0004 and 0007)
--
-- The reasoning is 0004's: the anon key is in every APK, so anyone can insert
-- into these tables, and a cap on the table as a whole — rather than per
-- caller, which would mean storing something about the caller — keeps a flood
-- from filling the free tier's disk.
--
-- Each guard also stamps the row with the server's clock. Without that, a
-- caller could backdate its rows past the one-minute window the guard counts
-- and insert without limit. The same fix is applied to the two 0004 guards.
-- =============================================================================

create or replace function guard_checkin_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent bigint;
begin
  new.checked_in_at := now();

  select count(*) into recent
  from public.visitor_checkins
  where checked_in_at > now() - interval '1 minute';

  if recent >= 120 then
    raise exception 'Too many check-ins right now. Please try again in a minute.'
      using errcode = '53400';
  end if;

  return new;
end;
$$;

create or replace function guard_building_view_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent bigint;
begin
  new.viewed_at := now();

  select count(*) into recent
  from public.building_views
  where viewed_at > now() - interval '1 minute';

  if recent >= 600 then
    raise exception 'Too many building views right now.'
      using errcode = '53400';
  end if;

  return new;
end;
$$;

drop trigger if exists visitor_checkins_flood_guard on visitor_checkins;
create trigger visitor_checkins_flood_guard
  before insert on visitor_checkins
  for each row execute function guard_checkin_flood();

drop trigger if exists building_views_flood_guard on building_views;
create trigger building_views_flood_guard
  before insert on building_views
  for each row execute function guard_building_view_flood();

create or replace function guard_place_event_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent bigint;
begin
  new.happened_at := now();

  select count(*) into recent
  from public.place_events
  where happened_at > now() - interval '1 minute';

  if recent >= 600 then
    raise exception 'Too many place events right now.' using errcode = '53400';
  end if;

  return new;
end;
$$;

create or replace function guard_wayfinding_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent bigint;
begin
  new.happened_at := now();

  select count(*) into recent
  from public.wayfinding_events
  where happened_at > now() - interval '1 minute';

  if recent >= 600 then
    raise exception 'Too many wayfinding events right now.' using errcode = '53400';
  end if;

  return new;
end;
$$;

create or replace function guard_path_walk_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent bigint;
begin
  new.walked_at := now();

  select count(*) into recent
  from public.path_walks
  where walked_at > now() - interval '1 minute';

  if recent >= 600 then
    raise exception 'Too many path walks right now.' using errcode = '53400';
  end if;

  -- A year is plenty for "not walked lately"; older rows only take space.
  -- Checked on roughly one insert in a hundred rather than every one.
  if random() < 0.01 then
    delete from public.path_walks where walked_at < now() - interval '400 days';
  end if;

  return new;
end;
$$;

-- Walk traces are the only rows here of any size (up to 400 points), so the
-- cap is tighter and has a daily ceiling as well: 200 shared walks a day is
-- far beyond this campus, and at most about 3 MB. Each insert also clears
-- traces past the 30 days they are kept for.
create or replace function guard_walk_trace_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_minute bigint;
  last_day bigint;
begin
  new.recorded_at := now();

  delete from public.walk_traces where recorded_at < now() - interval '30 days';

  select
    count(*) filter (where recorded_at > now() - interval '1 minute'),
    count(*) filter (where recorded_at > now() - interval '1 day')
  into last_minute, last_day
  from public.walk_traces
  where recorded_at > now() - interval '1 day';

  if last_minute >= 10 or last_day >= 200 then
    raise exception 'Too many shared walks right now.' using errcode = '53400';
  end if;

  return new;
end;
$$;

drop trigger if exists place_events_flood_guard on place_events;
create trigger place_events_flood_guard
  before insert on place_events
  for each row execute function guard_place_event_flood();

drop trigger if exists wayfinding_events_flood_guard on wayfinding_events;
create trigger wayfinding_events_flood_guard
  before insert on wayfinding_events
  for each row execute function guard_wayfinding_flood();

drop trigger if exists path_walks_flood_guard on path_walks;
create trigger path_walks_flood_guard
  before insert on path_walks
  for each row execute function guard_path_walk_flood();

drop trigger if exists walk_traces_flood_guard on walk_traces;
create trigger walk_traces_flood_guard
  before insert on walk_traces
  for each row execute function guard_walk_trace_flood();


-- =============================================================================
-- 14. VERIFY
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
