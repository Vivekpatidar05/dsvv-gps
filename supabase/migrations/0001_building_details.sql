-- ---------------------------------------------------------------------------
-- Richer building information
--
-- Run this once in the Supabase SQL editor. Everything is additive and every
-- statement is guarded, so running it twice is harmless.
--
-- The array and jsonb columns hold stable English keys, never display text:
-- the app shows a visitor 'Drinking water' or 'पीने का पानी' from the same
-- stored 'drinking_water'. Storing the label instead would make the row
-- untranslatable and would break the moment a label was reworded.
-- ---------------------------------------------------------------------------

alter table buildings
  -- Amenities present in the building. Keys from FACILITIES in the apps.
  add column if not exists facilities       text[] default '{}',
  -- Departments housed here, as free text — 'Computer Science', 'Journalism'.
  add column if not exists departments      text[] default '{}',
  -- Head, warden or in-charge, and how to reach them.
  add column if not exists in_charge        text,
  add column if not exists email            text,
  add column if not exists website_url      text,
  -- How a visitor finds it when the map is not enough.
  add column if not exists landmark         text,
  add column if not exists nearest_gate     text,
  -- open | permission | residents
  add column if not exists entry_rule       text,
  -- Weekday keys: sun mon tue wed thu fri sat
  add column if not exists closed_on        text[] default '{}',
  -- [{ "floor": "Ground", "use": "Reception and office" }, ...]
  add column if not exists floor_guide      jsonb  default '[]'::jsonb,
  add column if not exists established_year int,
  -- Also matched by search, so 'Arvind Hostel' finds 'Arvind Bhawan Hostel'.
  add column if not exists alt_names        text[] default '{}';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'buildings_entry_rule_check'
  ) then
    alter table buildings add constraint buildings_entry_rule_check
      check (entry_rule is null or entry_rule in ('open', 'permission', 'residents'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'buildings_established_year_check'
  ) then
    -- A typo of 199 or 19900 is far likelier than a genuine outlier, and a
    -- nonsense year is shown to every visitor until someone notices it.
    alter table buildings add constraint buildings_established_year_check
      check (
        established_year is null
        or established_year between 1800 and extract(year from now())::int + 1
      );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'buildings_floor_guide_is_array'
  ) then
    alter table buildings add constraint buildings_floor_guide_is_array
      check (jsonb_typeof(floor_guide) = 'array');
  end if;
end $$;
