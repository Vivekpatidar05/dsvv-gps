-- =============================================================================
-- 0007 — CAMPUS INTELLIGENCE
--
-- WHY
--   One migration for the tables and columns behind eight app features, so the
--   database changes in one step rather than eight:
--
--     1. SHADE AND 3D        building outlines and heights, covered and
--                            tree-lined paths, and which way a photo spot
--                            faces — the cool route, the 3D campus and the
--                            photo spots' best light.
--     2. INDOOR MAPS         floor plans, corridors, rooms, stairs and lifts,
--                            for directions to a room.
--     3. LEARNING            anonymous place events, so the visit planner can
--                            learn how long people really stay and where they
--                            go next.
--     4. WAYFINDING          anonymous junction outcomes, so the dashboard can
--                            show where visitors take wrong turns and whether
--                            a new sign helped.
--     5. WALKED PATHS        opt-in walk traces and which paths get walked, so
--                            the dashboard can suggest paths nobody has mapped
--                            and flag paths nobody uses.
--     6. FLOOD GUARDS        the 0004 protection, extended to every new table
--                            the public can write to.
--
--   Group mode (locations shared inside a family or yatra group) needs no
--   table: positions travel between phones through Supabase Realtime and are
--   never stored.
--
-- PRIVACY
--   Nothing here identifies a visitor. Event rows carry a place, a junction or
--   a path — never a device, an account or an IP address. The one exception to
--   "coarse" is walk_traces, which holds the shape of a walk; it is sent only
--   by visitors who switch on "Share my walks", has its first and last 100 m
--   cut off on the phone so no one's hostel or home is revealed, and is
--   deleted after 30 days.
--
--   The public can INSERT into the event tables and read nothing back, exactly
--   like visitor_checkins and building_views. What the app needs from them —
--   typical visit lengths, where people go next — is served by two functions
--   that return totals only, and only once enough visits stand behind a
--   figure that no single visit can be picked out of it.
--
-- SAFE TO RUN
--   Adds columns and tables; drops and rewrites nothing that holds data. Every
--   statement is guarded, so re-running is harmless. Until this has been run,
--   both apps keep working without the new features rather than failing.
--
-- ORDER
--   Run after 0006_help_points.sql.
-- =============================================================================


-- =============================================================================
-- 1. SHADE AND 3D
-- =============================================================================

-- A building's footprint as a ring of [longitude, latitude] pairs, first point
-- not repeated. Drawn or copied on the dashboard; used for the 3D campus and
-- to cast each building's shadow.
alter table buildings add column if not exists outline jsonb;

-- Measured height, when someone knows it. Left empty, the app estimates
-- 3.5 m a floor from floor_count and the dashboard says it is an estimate.
alter table buildings add column if not exists height_metres double precision;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'buildings_outline_shape') then
    alter table buildings add constraint buildings_outline_shape
      check (outline is null
             or (jsonb_typeof(outline) = 'array'
                 and jsonb_array_length(outline) between 3 and 200));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'buildings_height_range') then
    alter table buildings add constraint buildings_height_range
      check (height_metres is null or height_metres between 1 and 150);
  end if;
end;
$$;

-- A roofed walkway keeps off sun and rain; trees keep off most of the sun.
alter table campus_paths add column if not exists is_covered boolean default false;
alter table campus_paths add column if not exists is_tree_lined boolean default false;

-- The compass direction the camera points from a photo spot, 0 = north,
-- clockwise. With it the app can tell when the sun is behind the
-- photographer, which is when the subject is well lit.
alter table photo_spots add column if not exists facing_degrees double precision;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'photo_spots_facing_range') then
    alter table photo_spots add constraint photo_spots_facing_range
      check (facing_degrees is null or (facing_degrees >= 0 and facing_degrees < 360));
  end if;
end;
$$;


-- =============================================================================
-- 2. INDOOR MAPS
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
-- 3. LEARNING FROM VISITS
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
-- 4. WAYFINDING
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
-- 5. WALKED PATHS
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
-- 6. FLOOD GUARDS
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
-- VERIFY
-- =============================================================================

-- Every new table has row level security on:
-- select tablename, rowsecurity from pg_tables
--  where schemaname = 'public'
--    and tablename in ('floor_plans', 'indoor_paths', 'indoor_places', 'place_events',
--                      'wayfinding_events', 'junction_signs', 'walk_traces', 'path_walks',
--                      'path_suggestion_dismissals');

-- The learning functions answer (empty until visitors use the new app):
-- select * from place_learning();
-- select * from next_place_counts();
