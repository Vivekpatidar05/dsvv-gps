-- ---------------------------------------------------------------------------
-- Hindi for everything a visitor reads
--
-- Run this once in the Supabase SQL editor, after 0001. Additive and guarded,
-- so running it twice is harmless.
--
-- The app already switches its own interface between English and Hindi, but
-- the words that come out of these tables stayed English whichever language was
-- chosen — a Hindi reader got a Hindi page with an English building name on it.
-- Every column below is the Hindi counterpart of one that is displayed.
--
-- Left deliberately without one: contact, email, website_url (not language),
-- established_year (a number), and the key-based columns facilities, closed_on
-- and entry_rule, which the app already translates from their keys.
--
-- alt_names needs no counterpart either. It is only ever matched against, never
-- shown, so Hindi aliases belong in the same list as the English ones.
--
-- floor_guide gains no column: its entries grow `floor_hi` and `use_hi` inside
-- the jsonb, so a floor and its translation cannot drift apart.
-- ---------------------------------------------------------------------------

alter table buildings
  add column if not exists name_hi         text,
  add column if not exists short_desc_hi   text,
  add column if not exists capacity_hi     text,
  add column if not exists landmark_hi     text,
  add column if not exists nearest_gate_hi text,
  add column if not exists in_charge_hi    text,
  -- Paired with departments by position; a shorter list simply falls back to
  -- English for the entries it does not reach.
  add column if not exists departments_hi  text[] default '{}';

alter table tourist_spots
  add column if not exists name_hi                   text,
  add column if not exists short_desc_hi             text,
  add column if not exists spiritual_significance_hi text,
  add column if not exists historical_period_hi      text,
  add column if not exists best_visit_time_hi        text,
  add column if not exists dress_code_hi             text;

alter table photo_spots
  add column if not exists name_hi        text,
  add column if not exists description_hi text,
  add column if not exists best_time_hi   text;
