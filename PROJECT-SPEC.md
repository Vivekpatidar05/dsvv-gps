# DSVV GPS — Smart Campus Navigation & Information System

## What this project is

A campus navigation and information system for **Dev Sanskriti Vishwavidyalaya (DSVV), Haridwar** — a 93-acre campus where visitors regularly get lost. This is my MCA (Data Science) final-year Major Project, approved by my HOD.

The system has **two separate applications sharing one backend**:

1. **Admin Dashboard** (React web app) — staff manage all building data, photos, QR codes, and see visitor analytics
2. **Mobile App** (React Native + Expo) — visitors navigate the campus, scan QR codes, hear audio guides

**Build the admin dashboard FIRST.** The mobile app cannot be meaningfully built or tested until real DSVV building data exists in the database.

---

## Hard constraints

- **Everything must run on free tiers.** No paid services, no credit card required. The department tests this before any budget is approved.
- Target platform for testing: **Android** (iOS later)
- The admin dashboard must be usable by **non-technical university staff** — no SQL, no coordinates typed by hand, no jargon
- All secrets go in `.env` files, never committed. Add `.env` to `.gitignore` immediately.

---

## Tech stack (already decided — do not substitute)

| Layer | Technology | Free tier |
|---|---|---|
| Mobile app | React Native + Expo (TypeScript) | Free |
| Admin dashboard | React + Vite + TypeScript + Tailwind CSS | Free |
| Database | Supabase (PostgreSQL) | 500 MB free |
| Media storage | Supabase Storage | 1 GB free, 5 GB egress/month |
| Maps | Mapbox GL JS (web) + `@rnmapbox/maps` (mobile) | 50k loads/month free |
| Navigation (MVP) | Deep link to Google Maps | Always free |
| Audio guide | `expo-speech` (on-device TTS) | Free, unlimited |
| Push notifications | Firebase Cloud Messaging | Free (Spark plan) — Phase 2 only |
| Admin hosting | Vercel | Free |
| Mobile builds | EAS Build | 30 builds/month free |

### Amendment: media storage moved from Firebase to Supabase (10 Aug 2026)

Firebase Storage would not provision on the Spark plan without a billing
account, which breaks the no-credit-card constraint. Media therefore lives in
Supabase Storage. Two consequences worth knowing:

- **It is more secure, not less.** A Supabase Auth session does not authenticate
  to Firebase, so Firebase Storage rules could not have told a signed-in DSVV
  admin apart from an anonymous stranger without a custom-token exchange. In
  Supabase, the admin's existing login *is* the credential, and storage uses the
  same RLS mechanism as every other table.
- **1 GB instead of 5 GB**, so images are compressed to WebP in the browser
  before upload (~200 KB each, plus a 400px thumbnail). Estimated need is
  ~120 MB. Videos are **never** uploaded — `video_url` holds a YouTube link.

Firebase remains in the stack for Cloud Messaging in Phase 2, which is free on
the Spark plan and needs no card.

---

## Repository structure

```
dsvv-gps/
├── PROJECT-SPEC.md                 ← this file
├── .gitignore
├── admin-dashboard/          ← BUILD THIS FIRST
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   ├── lib/supabase.ts
│   │   ├── lib/storage.ts
│   │   └── types/
│   ├── .env.example
│   └── package.json
├── mobile-app/               ← BUILD SECOND
│   ├── app/
│   ├── components/
│   ├── lib/
│   └── package.json
└── supabase/
    └── schema.sql            ← single source of truth for the DB
```

---

## Database schema

Write this to `supabase/schema.sql`. I will run it in the Supabase SQL editor myself.

```sql
-- Buildings: hostels, academic blocks, admin offices, sports facilities
create table buildings (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,              -- 'chaitanya-bhawan' — used in QR deep links
  name text not null,
  category text not null,                 -- academic | hostel | temple | admin | sports | facility
  short_desc text,                        -- one line shown on the map card
  description text,                       -- full text, spoken by the audio guide
  description_hi text,                    -- Hindi narration script
  latitude double precision not null,
  longitude double precision not null,
  floor_count int,
  capacity text,
  opens_at time,
  closes_at time,
  contact text,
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
create table tourist_spots (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text not null,                 -- temple | heritage | garden | research
  short_desc text,
  description text,
  description_hi text,
  spiritual_significance text,
  historical_period text,
  best_visit_time text,
  dress_code text,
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
create table photo_spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  best_time text,                         -- 'Golden hour', 'Sunrise'
  latitude double precision not null,
  longitude double precision not null,
  sample_photos text[] default '{}',
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Anonymous visitor check-ins (main gate QR)
create table visitor_checkins (
  id uuid primary key default gen_random_uuid(),
  gate text default 'main',
  checked_in_at timestamptz default now()
);

-- Anonymous building view events → powers the crowd heat map
create table building_views (
  id uuid primary key default gen_random_uuid(),
  building_id uuid references buildings(id) on delete cascade,
  viewed_at timestamptz default now()
);
```

**Row Level Security:** public anonymous role gets `SELECT` only on `buildings`, `tourist_spots`, `photo_spots`. Public role gets `INSERT` only on `visitor_checkins` and `building_views`. All writes to content tables require an authenticated admin session. Include these policies in `schema.sql`.

Tables added since follow the same rules, and `supabase/schema.sql` is the complete current schema: `campus_paths` and `help_points` (migration 0006) are readable by the public, active rows only; `path_recordings` is insert-only for the public.

---

## Design system

Both applications use the same visual identity: champagne and bronze on warm
paper, with a burnt-saffron accent. The palette reflects DSVV — the bronze of
its architecture and brass, the saffron of its spiritual character.

```
--brand:       #694D23   (primary — buttons, headers, active states)
--brand-2:     #8C682C   (gradient partner)
--accent:      #9C5416   (accent — highlights, QR badges, CTAs)
--accent-lt:   #F7E7D5
--teal:        #0F7A5F   (success, "open now", academic markers)
--clay:        #B23B2E   (temple markers)
--sky:         #1A5FA8   (administrative markers)
--leaf:        #3E8E4E   (sports markers)
--paper:       #F8F5EE   (page background — warm off-white)
--line:        #E0DCCC   (borders)
--ink:         #282D24   (primary text)
--muted:       #74776B   (secondary text)
--subtle:      #8A8D81   (faintest tier — hints, placeholders)
```

`brand` and `accent` are two different colours and must stay that way. The
bronze fills; the saffron marks what asks to be noticed. Setting them equal
removes every distinction the interfaces draw with them.

The mobile app carries a second, dark palette — obsidian grounds with a lifted
champagne — behind the same token names, so a screen is written once. Its
values live in `mobile-app/src/lib/theme.ts`, which is the source of truth for
mobile; `admin-dashboard/src/index.css` is the source of truth for the
dashboard, which matches the table above exactly.

The mobile app's light ("pearl") mode sits one step deeper than the table. The
paper ground above, with near-white cards on it, read as glare on a phone held
outdoors, so the app uses a sandstone ground and brings its cards forward from
it rather than letting them dissolve into it:

```
bg #EAE5DA · surface #F4F1E9 · surfaceAlt #E0D9CA · border #D4CBB9
text #25281F · textMuted #5D6054 · textSubtle #717467
brand #86632A · brandDeep #654A21 · accent #914E18
```

The hues are the same family; every value was lowered with the ground so body
text still clears 4.5:1 on the darkest surface it sits on. The dashboard, used
indoors on a monitor, keeps the paper values.

Category → marker colour:
`academic` → teal · `hostel` → #C97C12 · `temple` → clay · `admin` → sky · `sports` → leaf · tourist spots → accent

Marker colours deliberately sit outside the champagne palette. A marker's
colour is how a category is told apart at a glance on a crowded map, so the
hues have to be far apart from one another and from the brand.

**Typography:** `Playfair Display` for editorial headings, `Manrope` for
interface labels and numbers, `DM Sans` for body text. Load from Google Fonts.

**Legibility:** 11px is the floor for any text on mobile, and every heading is
set at a line height of at least 1.3× — neither Playfair Display nor DM Sans
carries a Devanagari glyph, so Hindi falls back to the system face, which needs
more vertical room than the Latin it replaces.

**Style rules:** generous border radius (12–20px), soft shadows not hard borders, no emoji as primary UI icons (use `lucide-react` on web, `lucide-react-native` on mobile). Category tags are pill-shaped with tinted backgrounds.

---

## PHASE 1 — Admin Dashboard (build this now)

### Setup
- Vite + React + TypeScript + Tailwind CSS
- `@supabase/supabase-js`, `react-router-dom`, `lucide-react`, `recharts`, `mapbox-gl`, `qrcode.react`
- `.env.example` listing every required variable with a comment explaining where to get it

### Pages

**`/login`** — Supabase Auth email + password. Redirect to `/` when authenticated. Protect all other routes.

**`/` — Dashboard**
Stat cards: total buildings, total tourist spots, visitors on campus today, total check-ins this week. Bar chart of the 10 most-viewed buildings (from `building_views`). Recent check-ins list.

**`/buildings` — Buildings list**
Searchable, filterable table: name, category tag, active status, last updated, Edit button. "Add building" button top right.

**`/buildings/new` and `/buildings/:id/edit`**
Full form covering every column. Critically:
- Coordinates are set by **clicking a Mapbox map to drop a pin** — never by typing numbers
- Photos upload by **drag and drop** to Supabase Storage, compressed to WebP in the browser first; show thumbnails; allow reorder and setting a cover photo
- Two description fields (English, Hindi) in tabs, with a "Preview audio" button using the browser's `speechSynthesis` so the admin can hear how the narration sounds before saving
- Category picker shows the actual marker colour next to each option

**`/tourist-spots`** — same pattern, plus the tourist-specific fields

**`/photo-spots`** — same pattern, simpler form

**`/qr-codes` — QR Centre**
Lists every building and tourist spot. Per row: a rendered QR encoding `dsvvgps://building/{slug}` (or `dsvvgps://spot/{slug}`), a "Download PNG" button, and a "Print sheet" view that lays out 6 QR codes per A4 page with the building name printed above each — matching the gate board design (brand header bar, building name, QR, "Scan for information & audio guide", accent DSVV GPS footer). QR modules print in `--ink`, not the brand: a sign is scanned in whatever light the campus has, and the bronze more than halves the contrast ratio.

**`/analytics`** — visitor trends over time, peak hours, building popularity, all from `visitor_checkins` and `building_views`.

### Rules for Phase 1
- Every page is fully responsive
- Loading skeletons, not spinners
- Empty states that tell the admin what to do next
- Confirm dialogs before any delete
- Toast notifications on save
- All database types in `src/types/database.ts`, derived from the schema

---

## PHASE 2 — Mobile App (after Phase 1 is working and real data is entered)

Screens: campus map with markers and search, building detail with auto-playing audio guide and language switcher, QR scanner, Tourist Mode list and detail with 360° panorama, gate check-in screen, offline caching, AR navigation view.

Added later:

- **Plan My Visit** — the visitor gives a time budget, interests and a starting point; the app chooses which places to see and in what order, respecting opening hours, and walks them through each stop. This is the orienteering problem with time windows, solved exactly on the phone by dynamic programming over subsets for up to 14 candidate places, and by best-ratio insertion with 2-opt beyond that (`mobile-app/src/lib/visit-planner.ts`, checked against brute force by `mobile-app/scripts/test-visit-planner.mjs`).
- **Help & safety** — where the visitor is, the nearest gate and help desk, one-tap calls, sending their location, and the nearest water, toilets, medical room, food, ATM and parking. Works with no connection. Campus contacts and gates come from the `help_points` table, which staff edit on the dashboard's Help points page; India's national emergency numbers (112, 108, 1091) are built in, and no campus number is ever invented.

Campus intelligence (tables and columns in `supabase/migrations/0007_campus_intelligence.sql`):

- **Walking position that knows the paths** — a particle filter on the campus path graph fuses step counting (accelerometer), the compass (weighted by how far it can be trusted) and GPS, so a wrong turn is caught a few steps after the junction instead of 35 m off the route (`mobile-app/src/lib/particle-filter.ts`, `step-detector.ts`, `route-watch.ts`; `scripts/test-positioning.mjs`, also on the real paths with `--live`).
- **Group mode** — a family or yatra group shares live positions through Supabase Realtime under an unguessable code or QR; the app picks the fairest meeting point (least worst walk for anyone, step-free if anyone needs it) and warns when someone strays. Positions are never stored (`group.ts`, `group-session.tsx`).
- **Cool and dry routes, and a 3D campus** — the sun's position (NOAA equations), building shadows cast from outlines drawn on the dashboard, and Pareto-optimal routes (Martins' label-setting) that trade a little distance for shade, or for covered walkways in rain; buildings in 3D with their shadows, and the best light for each photo spot (`sun.ts`, `shade.ts`, `cool-route.ts`).
- **Indoor directions to a room** — floor plans, corridors, rooms, stairs and lifts drawn on the dashboard's Indoor map page; the app routes from the campus path to the room door, counts floors with the barometer and steps along corridors (`indoor.ts`, `app/indoor/[slug].tsx`).
- **Guidance for blind and low-vision visitors** — clock-face directions with step counts, a vibration that quickens as the phone points the right way, a stereo sound beacon in headphones, and "What's around me" by pointing the phone (`guidance.ts`, `audio-beacon.ts`, `app/around.tsx`).
- **A planner that learns** — visit times from anonymous arrive-and-leave events (shrunk towards the planned figure while few), each visitor's own walking pace (kept on the phone), and "people went next to…", backtested on the dashboard against suggesting popular places (`learning.ts`, `place_learning()`).
- **Where visitors get lost** — every junction a guided walk passes is recorded as right or wrong; the dashboard's Wrong turns page flags junctions whose 95% Wilson interval sits above the campus average, and judges each sign put up with a before-and-after two-proportion test.
- **The map that draws itself** — visitors who opt in share the shape of their walks (ends trimmed); the dashboard map-matches them with a hidden Markov model and suggests unmapped paths two or more walks took, flags paths nobody walks, and checks the network for loose ends using the app's own joining rules.
- **Content studio** — completeness scores and a fix-first list (views × what is missing), photo checks for blur, light and size, faces found (MediaPipe BlazeFace) and blurred before upload, and Hindi drafts to correct on every form.

Deep link scheme: `dsvvgps://` configured in `app.json` with Android intent filters.

Do not start Phase 2 until I say so.

---

## How I want you to work

1. **Ask me before assuming.** If a decision affects architecture or the database, ask first.
2. **Build in small, verifiable steps.** Finish one page, tell me how to test it, wait for me to confirm before moving on.
3. **Never invent DSVV data.** Use obvious placeholders like `[BUILDING NAME]` — I will supply the real building names, coordinates, and descriptions.
4. **Tell me exactly what I need to do externally** — creating the Supabase project, running the schema, getting a Mapbox token — with the precise steps and where to paste the resulting keys.
5. **Explain as you go.** I am learning this stack, and I have to defend every technical choice to my department. When you pick an approach, say why in one or two lines.
6. Commit-worthy checkpoints: after setup, after auth, after each page.

---

## Current status

Nothing built yet. Starting from an empty folder.
