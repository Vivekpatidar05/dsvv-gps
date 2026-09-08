-- =============================================================================
-- 0005 — REMOVE THE SANSKRIT NARRATION TRACK
--
-- WHY
--   The app offers audio guides in English, Hindi and Sanskrit. The Sanskrit
--   track is being dropped: it is a third script to write for every building
--   and tourist spot, Android ships a Sanskrit voice on almost no device, and
--   nobody had written a word of it. The app now offers English and Hindi.
--
-- SAFE TO RUN
--   Nothing is lost. Before writing this migration both columns were checked
--   against the live database and every row was null:
--
--       buildings      rows with description_sa: 0 of 9
--       tourist_spots  rows with description_sa: 0 of 1
--
--   Re-running is harmless — `if exists` guards both drops.
--
--   Should Sanskrit ever be wanted again, adding the column back is one line;
--   it is the three-language editor and the voice fallbacks that cost effort,
--   and those live in the application code.
--
-- ORDER
--   Run after 0004_event_flood_guard.sql.
-- =============================================================================

alter table buildings     drop column if exists description_sa;
alter table tourist_spots drop column if exists description_sa;
