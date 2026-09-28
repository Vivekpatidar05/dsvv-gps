# DSVV GPS — Mobile App

Visitor-facing campus navigation app. React Native + Expo, reading the same
Supabase database the admin dashboard writes to. See `../PROJECT-SPEC.md` for
the full specification.

## ⚠️ Expo Go will not work

This app uses **`@rnmapbox/maps`**, which contains native code that is not
bundled into Expo Go. Running `npx expo start` and scanning with Expo Go will
crash the moment a map renders.

You need a **development build** — a custom version of the app containing the
native modules, installed once on the device. After that, `npx expo start`
connects to it exactly like Expo Go and JavaScript changes still hot-reload.

### Making a development build

```bash
npm install -g eas-cli
eas login                 # free Expo account
eas build:configure
eas build --profile development --platform android
```

EAS builds in the cloud (30 builds/month free), then gives a QR code to install
the APK on an Android phone. Repeat this **only** when native dependencies
change — day-to-day JavaScript work needs no rebuild.

The Mapbox **download token is no longer required** — that requirement was
removed by Mapbox, and the `@rnmapbox/maps` config plugin marks the option
deprecated.

## Running it

```bash
npm install
cp .env.example .env      # then fill in every value — see the comments in that file
npx expo start            # then open the development build on your phone
```

## Layout

```
src/
├── app/              Expo Router — each file is a screen, the filename is the route
│   ├── _layout.tsx   fonts, splash, shared header styling, group mode
│   └── (tabs)/       home, map, buildings, tourist, saved, scan, more
├── components/       shared UI
├── lib/
│   ├── env.ts        reads and validates .env at startup
│   ├── supabase.ts   the typed Supabase client, configured for anonymous use
│   └── theme.ts      DSVV design tokens — colours, spacing, fonts
└── types/
    └── database.ts   COPY of admin-dashboard/src/types/database.ts
```

## Notes

- **`src/types/database.ts` is duplicated, not shared.** The two apps are
  separate npm projects. If you change the schema, update `schema.sql`, the
  dashboard's copy, and this one in the same commit.
- **Visitors are never signed in.** Row level security gives the anonymous role
  exactly two powers: read published content, and insert a check-in or a
  building view. `supabase.ts` therefore disables session persistence and token
  refresh — there is no session, and a background refresh timer would cost
  battery for nothing.
- **Use an unrestricted Mapbox token here.** URL restrictions work by checking
  the HTTP `Referer` header, which a native app does not send, so a restricted
  token returns 403. The restricted one belongs to the web dashboard only.
- **Deep links** are `dsvvgps://building/{slug}`, `dsvvgps://spot/{slug}` and
  `dsvvgps://checkin`. These are printed on physical signs — the scheme and
  slugs cannot change without reprinting every board on campus.
- **`preview` and `production` build for phones only.** `eas.json` sets
  `ORG_GRADLE_PROJECT_reactNativeArchitectures`, which Gradle reads as the
  project property React Native's plugin looks for. Without it the APK also
  carries `x86` and `x86_64` — 106 MB of libraries no physical Android phone
  can execute, because those are emulator architectures. The `development`
  profile deliberately keeps all four so the app still runs in an emulator on
  a laptop.
- **The visit planner has its own test.** `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON
  scripts/test-visit-planner.mjs` (Node 23.6+) checks the exact solver against
  brute force on hundreds of random campuses and measures the heuristic
  against it. The planner is plain TypeScript with no React Native imports, so
  Node runs it directly.
- **All the logic checks run with `npm test`** (Node 23.6+), which runs every
  `scripts/test-*.mjs` in turn: positioning, the path network, guidance, indoor
  routing, shade and the cool route, group mode and its links, learning, the
  outbox that sends anonymous events, walk traces and the visit planner.
  `scripts/ts-hooks.mjs` lets Node load `src/lib` exactly as
  Metro does. `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON
  scripts/test-positioning.mjs --live` also replays walks on the real campus
  paths.
- **Campus intelligence needs migration 0007.** Until
  `supabase/migrations/0007_campus_intelligence.sql` has been run, the app works
  exactly as before: indoor maps, outlines, photo directions and the learned
  figures read as "none yet". Anonymous events (views, junctions, shared walks)
  are dropped rather than retried while the tables are missing, so nothing is
  learned until the migration runs — see the note in `src/lib/outbox.ts`.
- **Two native modules arrived with 0007's features** — `expo-audio` (the sound
  beacon) and `expo-task-manager` (sharing a group location with the screen
  off). Both are loaded with `require` inside `try`, so an installed APK built
  before them keeps working on an over-the-air update and simply offers
  neither; a new APK turns them on. `index.ts` is the entry point (not
  `expo-router/entry`) because a background task must be defined before
  anything else runs.
- **The Expo packages are held at the release the installed APKs were built
  with** (`expo.install.exclude` in `package.json`), so `expo-doctor` does not
  ask for newer patch versions. Over-the-air updates reach every APK with the
  same `runtimeVersion` (the app version, 1.1.0); upgrading native packages
  under it would send JavaScript to APKs whose native half does not match.
  Upgrade them together with a new app version and a new APK.
- **Help points need migration 0006.** Until
  `supabase/migrations/0006_help_points.sql` has been run, the Help screen still
  works — national numbers, the visitor's position, facilities recorded on
  buildings — and treats the missing table as "no help points yet", not as an
  error.
- **`preview` is `arm64-v8a` only; `production` keeps `armeabi-v7a` too.** The
  two profiles differ on purpose. A phone installs one architecture and
  ignores the rest, so carrying 32-bit ARM in a sideloaded test APK added
  32.7 MB that no 64-bit handset — anything made since roughly 2015 — ever
  executes. Dropping it takes the APK from 115 MB to about 80 MB, at the cost
  that a genuinely 32-bit phone now fails at install time; that is the honest
  failure, and it is visible rather than a crash. `production` builds an
  `.aab` and Play splits by architecture before download, so keeping 32-bit
  there widens who can install without costing any user a byte.
