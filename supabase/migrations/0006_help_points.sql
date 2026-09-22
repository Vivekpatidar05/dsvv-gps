-- =============================================================================
-- 0006 — HELP POINTS
--
-- WHY
--   The app's Help screen answers the questions of someone who is lost or in
--   trouble on campus: where is the nearest gate, where is the help desk, who
--   do I call. None of that fits the existing tables. A gate is not a
--   building, a security control room may be only a phone number, and a
--   drinking-water tap by the garden belongs to no building at all.
--
--   A help point is anything a visitor may need in that moment that is not a
--   building: something to walk to, something to call, or both. Water, toilets
--   and the like inside a building stay where they already are, in
--   buildings.facilities; this table is for the ones outside.
--
--   The phone numbers are DSVV's to supply. The app shows only what staff have
--   entered here, alongside India's national emergency numbers, and never
--   invents a campus number.
--
-- SAFE TO RUN
--   Creates one new table and its policies; touches nothing that exists.
--   Re-running is harmless — every statement is guarded.
--
--   Until this has been run, the app's Help screen still works — it shows the
--   national numbers, the visitor's position and the facilities recorded on
--   buildings — and simply has no gates or campus contacts to list.
--
-- ORDER
--   Run after 0005_drop_sanskrit_narration.sql.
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
