-- =============================================================================
-- 0004 — FLOOD GUARD ON THE EVENT TABLES
--
-- WHY THIS EXISTS
--   visitor_checkins and building_views accept inserts from the anon role:
--
--       create policy "Public records a check-in" on visitor_checkins
--         for insert to anon, authenticated with check (true);
--
--   That is necessary — a visitor scans the gate QR without signing in. But it
--   means anyone holding the anon key, which can be extracted from any
--   installed APK, can insert rows into these two tables without limit.
--
--   The only thing standing in the way today is COOLDOWN_MS in
--   mobile-app/src/lib/checkin.ts, and that is a value in AsyncStorage on the
--   visitor's own phone. Clearing the app's storage resets it, and anyone
--   calling the REST endpoint directly never consults it at all. A client-side
--   cooldown is a courtesy to honest users, not a control.
--
--   Two things follow from a flood. The footfall and popular-building figures
--   the dashboard reports become fiction, which matters because those numbers
--   are the project's evidence that the app is used. And these are the only
--   two tables that grow without bound, so sustained inserts fill the free
--   tier's disk, at which point Supabase suspends the project and the campus
--   app stops working for everybody.
--
-- WHY A GLOBAL CAP AND NOT PER-VISITOR
--   Rate limiting per client needs something that identifies the client, and
--   the only candidate is the IP address in request.headers. Storing one would
--   undo the best privacy property this schema has: visitor_checkins holds a
--   gate name and a timestamp, building_views holds a building and a timestamp,
--   and neither can be traced to a person even by whoever holds the database.
--   Keeping that true is worth more than a tighter limit, so the cap below is
--   on the table as a whole and nothing about the caller is recorded.
--
--   The trade-off, stated plainly: someone flooding the table can push it past
--   the ceiling and make honest check-ins fail while they keep it up. That is a
--   nuisance for an optional feature. Unbounded growth takes the whole app
--   down and cannot be undone. This trades the second for the first.
--
-- THE NUMBERS
--   Set far above real use, so no visitor ever meets them. A gate QR sees a few
--   hundred scans on a busy day; 120 a minute is 7,200 an hour through one
--   gate. Building views are looser because one visitor opens several. Raise
--   them here if the campus ever genuinely needs more.
--
-- ORDER
--   Run after 0003_authorisation_hardening.sql.
-- =============================================================================


-- security definer for both functions below. The trigger fires as the anon
-- role, which has no select policy on these tables by design — so a plain
-- count() inside the trigger would be filtered to 0 by row level security and
-- the guard would never once fire. Running as the owner is what lets the check
-- see the rows it is counting.
--
-- Empty search_path, schema-qualified references: same reasoning as
-- set_updated_at() in schema.sql.

create or replace function guard_checkin_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent bigint;
begin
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


-- Both counts are served by the descending timestamp indexes already created
-- in schema.sql (visitor_checkins_checked_in_at_idx, building_views_viewed_at_idx),
-- so this costs an index range scan per insert rather than a table scan.

drop trigger if exists visitor_checkins_flood_guard on visitor_checkins;
create trigger visitor_checkins_flood_guard
  before insert on visitor_checkins
  for each row execute function guard_checkin_flood();

drop trigger if exists building_views_flood_guard on building_views;
create trigger building_views_flood_guard
  before insert on building_views
  for each row execute function guard_building_view_flood();
