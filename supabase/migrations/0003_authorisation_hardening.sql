-- =============================================================================
-- 0003 — AUTHORISATION HARDENING
--
-- WHY THIS EXISTS
--   schema.sql grants every signed-in user full write access:
--
--       create policy "Admins update buildings" on buildings
--         for update to authenticated using (true);
--
--   Nothing there says *which* signed-in users are admins. The whole campus
--   database is protected by one setting in the Supabase dashboard —
--   Authentication -> Sign In / Providers -> "Allow new users to sign up" —
--   which is not in version control and not visible from the code.
--
--   That setting is currently OFF, so the live database is safe today. But the
--   anon key is embedded in every installed APK and can be read out of one. If
--   the toggle is ever flipped on — by someone exploring the dashboard, by a
--   project restore, or by a future Supabase default — anyone holding that key
--   could register an account and immediately gain the right to rewrite or
--   delete every building, path and photograph on the campus map.
--
--   This migration replaces `using (true)` with `using (is_admin())`, so
--   authorisation becomes a fact recorded in a table rather than a toggle
--   nobody can see. Signing up would then get you an account with no powers.
--
-- SAFE TO RUN
--   The seed below copies every account that already exists into `admins`, so
--   whoever can sign in today can still sign in afterwards. Re-running is
--   harmless: every statement is guarded.
--
-- ADDING AN ADMIN LATER
--   Create the user under Authentication -> Users, then run:
--       insert into admins (user_id, email)
--       select id, email from auth.users where email = 'new.admin@dsvv.ac.in';
--   Creating the account is deliberately not enough on its own. That is the
--   point: two separate actions, so an account can never grant itself power.
--
-- ORDER
--   Run after 0001_building_details.sql and 0002_hindi_fields.sql.
-- =============================================================================


-- ---------------------------------------------------------------------------
-- 1. WHO IS AN ADMIN
-- ---------------------------------------------------------------------------

create table if not exists admins (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  email    text,                          -- copied for readability in the editor
  added_at timestamptz default now()
);

comment on table admins is
  'Accounts allowed to write campus data. Membership is granted by hand in the SQL editor, never by the application.';

-- Seed from the accounts that exist right now, so running this migration never
-- locks the current admin out of their own dashboard.
insert into admins (user_id, email)
select id, email from auth.users
on conflict (user_id) do nothing;

alter table admins enable row level security;

-- security definer so the check can read `admins` regardless of the policy
-- below — without it the lookup would be filtered by the very policy it is
-- being used to evaluate, and every admin would look like a stranger.
--
-- Empty search_path so the function cannot be hijacked by a shadowed table
-- name, matching set_updated_at() in schema.sql. Everything is schema-qualified
-- because of it.
--
-- auth.uid() sits in a sub-select so Postgres evaluates it once per query
-- rather than once per row.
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

comment on function is_admin is
  'True when the caller signed in as an account listed in admins.';

-- Deliberately the only policy on this table. There is no insert, update or
-- delete policy for any application role, so the admin list cannot be edited
-- through the API at all — only from the SQL editor, which runs as the table
-- owner and bypasses RLS.
drop policy if exists "Admins read the admin list" on admins;
create policy "Admins read the admin list"
  on admins for select
  to authenticated
  using (is_admin());


-- ---------------------------------------------------------------------------
-- 2. REQUIRE ADMIN FOR EVERY WRITE
--
-- The anon policies are untouched: visitors still read published content and
-- still record a check-in. Only the "Admins ..." policies change, and only in
-- their condition — `true` becomes `is_admin()`.
-- ---------------------------------------------------------------------------

-- buildings
drop policy if exists "Admins read all buildings" on buildings;
create policy "Admins read all buildings"
  on buildings for select to authenticated using (is_admin());

drop policy if exists "Admins insert buildings" on buildings;
create policy "Admins insert buildings"
  on buildings for insert to authenticated with check (is_admin());

drop policy if exists "Admins update buildings" on buildings;
create policy "Admins update buildings"
  on buildings for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete buildings" on buildings;
create policy "Admins delete buildings"
  on buildings for delete to authenticated using (is_admin());

-- tourist_spots
drop policy if exists "Admins read all tourist spots" on tourist_spots;
create policy "Admins read all tourist spots"
  on tourist_spots for select to authenticated using (is_admin());

drop policy if exists "Admins insert tourist spots" on tourist_spots;
create policy "Admins insert tourist spots"
  on tourist_spots for insert to authenticated with check (is_admin());

drop policy if exists "Admins update tourist spots" on tourist_spots;
create policy "Admins update tourist spots"
  on tourist_spots for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete tourist spots" on tourist_spots;
create policy "Admins delete tourist spots"
  on tourist_spots for delete to authenticated using (is_admin());

-- photo_spots
drop policy if exists "Admins read all photo spots" on photo_spots;
create policy "Admins read all photo spots"
  on photo_spots for select to authenticated using (is_admin());

drop policy if exists "Admins insert photo spots" on photo_spots;
create policy "Admins insert photo spots"
  on photo_spots for insert to authenticated with check (is_admin());

drop policy if exists "Admins update photo spots" on photo_spots;
create policy "Admins update photo spots"
  on photo_spots for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "Admins delete photo spots" on photo_spots;
create policy "Admins delete photo spots"
  on photo_spots for delete to authenticated using (is_admin());

-- visitor_checkins  (anon keeps its insert-only policy)
drop policy if exists "Admins read check-ins" on visitor_checkins;
create policy "Admins read check-ins"
  on visitor_checkins for select to authenticated using (is_admin());

drop policy if exists "Admins delete check-ins" on visitor_checkins;
create policy "Admins delete check-ins"
  on visitor_checkins for delete to authenticated using (is_admin());

-- building_views  (anon keeps its insert-only policy)
drop policy if exists "Admins read building views" on building_views;
create policy "Admins read building views"
  on building_views for select to authenticated using (is_admin());

drop policy if exists "Admins delete building views" on building_views;
create policy "Admins delete building views"
  on building_views for delete to authenticated using (is_admin());

-- campus_paths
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

-- path_recordings  (anon keeps its insert-only policy)
drop policy if exists "Admins read recordings" on path_recordings;
create policy "Admins read recordings"
  on path_recordings for select to authenticated using (is_admin());

drop policy if exists "Admins delete recordings" on path_recordings;
create policy "Admins delete recordings"
  on path_recordings for delete to authenticated using (is_admin());

-- storage: the media bucket stays publicly readable, but writing to it now
-- needs the same membership as writing a row.
drop policy if exists "Admins upload media" on storage.objects;
create policy "Admins upload media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and is_admin());

drop policy if exists "Admins update media" on storage.objects;
create policy "Admins update media"
  on storage.objects for update to authenticated
  using (bucket_id = 'media' and is_admin())
  with check (bucket_id = 'media' and is_admin());

drop policy if exists "Admins delete media" on storage.objects;
create policy "Admins delete media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'media' and is_admin());
