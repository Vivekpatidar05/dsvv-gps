# DSVV GPS — Admin Dashboard

Staff-facing web app for managing campus buildings, tourist spots, photo spots,
QR codes and visitor analytics. Part of the DSVV GPS project (see `../PROJECT-SPEC.md`
for the full specification).

## Running it

```bash
npm install
cp .env.example .env    # then fill in every value — see .env.example for where each key comes from
npm run dev
```

The dev server runs at http://localhost:5173.

## Scripts

| Command           | What it does                                     |
| ----------------- | ------------------------------------------------ |
| `npm run dev`     | Dev server with hot reload                       |
| `npm run build`   | Type-check (`tsc -b`) then production build       |
| `npm run preview` | Serve the production build locally               |
| `npm run lint`    | Lint with oxlint                                 |
| `npm test`        | Run the logic checks in `scripts/test-*.mjs` (Node 23.6+) |

## Layout

```
src/
├── pages/            route components, one per screen
├── components/       shared UI
├── lib/
│   ├── env.ts        reads and validates .env at startup
│   ├── supabase.ts   the typed Supabase client
│   └── storage.ts    media uploads — compression, thumbnails, delete
├── types/
│   ├── database.ts   TypeScript mirror of ../supabase/schema.sql
│   └── env.d.ts      types for import.meta.env
└── index.css         Tailwind v4 import + the DSVV design tokens
```

## Campus intelligence (migration 0007)

These pages and fields need `../supabase/migrations/0007_campus_intelligence.sql`
run once in the Supabase SQL Editor. Until it is, each shows a notice naming the
file, and everything else works as before.

| Where | What it does |
| ----- | ------------ |
| **Campus paths** | Marks paths **covered** or **tree-lined** (the app's shade and rain routes use them) and sets the surface. A **network check** runs the mobile app's own joining rules and lists loose ends — lines that stop a few metres short of another — with a one-click **Join**, and any part of the network no route can reach. **Paths people walk** map-matches visitors' shared walks against the paths (a hidden Markov model after Newson & Krumm, with an extra "off the paths" state) and suggests ways at least two walks took that nobody has mapped; publish or dismiss each. Paths no guided walk has used for 60 days are flagged. |
| **Buildings → Shape and height** | The building's outline — copied from the map's building data in one click, or traced on the satellite view — and its height, for the app's 3D campus and building shadows. |
| **Buildings → Indoor map** | Floor plans pinned onto the satellite view (drag to move, turn and resize), corridors, and rooms, doors, stairs and lifts per floor. A map check routes every room the way the app will and says what stops a route. |
| **Photo spots → Which way to point the camera** | A compass direction; the form shows today's golden hours with where the sun will be, exactly as the app will. |
| **Wrong turns** | Where guided visitors take the wrong branch, reroute or open Help. A junction is flagged only when a 95% Wilson interval puts its wrong-turn rate above the campus average; a sign put up there is judged before and after with a two-proportion test. |
| **Analytics → What the visit planner has learned** | Measured visit times against the planned ones, where people go next, and a backtest of the "where next" suggestions against simply suggesting popular places. |
| **Content studio** | Scores every place page for completeness and lists which to fix first — views × what is missing. |

On every form, **Draft Hindi from the English** writes a first translation to
correct — the browser's own translator when it has Hindi installed, otherwise
the free MyMemory service. An unedited draft is flagged, and saving one asks
first.

Every photo uploaded is checked for blur, poor light and faces. Faces are found
in the browser by Google's BlazeFace model (MediaPipe, Apache-2.0; the model is
in `src/assets/models`, the engine comes from the `@mediapipe/tasks-vision`
package), searched in overlapping tiles with a second look at each candidate,
and blurred before upload. The person uploading sees every face found and can
add or remove them.

Checked by `npm test`: map matching and path suggestions, the network rules,
outlines and footprints, indoor routing (against the mobile app's own code),
the sun (likewise), statistics, content scores, the walk and view counts,
photo checks and the face search.

## Deploying to Vercel

**Root Directory must be set to `admin-dashboard`** in the Vercel project
settings — the repository root holds the schema and, later, the mobile app.
Framework preset is Vite; build command and output directory are detected.

Set these environment variables in Vercel (Settings → Environment Variables),
for Production, Preview and Development. They are the same values as your local
`.env`:

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_MAPBOX_TOKEN`,
`VITE_CAMPUS_CENTER_LAT`, `VITE_CAMPUS_CENTER_LNG`, `VITE_CAMPUS_DEFAULT_ZOOM`

Vite reads `.env` only at build time, so **changing a variable in Vercel
requires a redeploy** before it takes effect.

### What `vercel.json` does, and why

- **The rewrite is not optional.** React Router handles routing in the browser,
  so no file exists at `/buildings` or `/qr-codes`. Without the catch-all
  rewrite to `index.html`, opening one of those URLs directly — or just
  refreshing the page — returns a 404 from Vercel. The filesystem is checked
  before rewrites, so real files under `/assets` are still served normally.
- **`/assets` is cached for a year.** Vite fingerprints those filenames, so a
  given URL's contents can never change; a returning admin re-downloads only
  `index.html`.
- **`X-Frame-Options: DENY`** — this dashboard has full write access to the
  campus database and must never be embeddable in someone else's page.
- **The Content Security Policy allows no outside scripts.** Two additions,
  both narrow: `'wasm-unsafe-eval'` lets the face finder's WebAssembly compile
  (JavaScript `eval` stays forbidden), and `api.mymemory.translated.net` is the
  Hindi draft fallback.

### After the first deploy

Restrict the Mapbox token to your deployed domain:
account.mapbox.com → the token → **URL restrictions** → add
`https://<your-project>.vercel.app/*`. Without this, anyone can lift the token
from the JavaScript bundle and spend your 50,000 free map loads.

## Notes

- **Tailwind is v4**, which has no `tailwind.config.js`. Colours, fonts, radii
  and shadows are declared in `src/index.css` under `@theme`; Tailwind turns
  each token into a utility class (`--color-saffron` → `bg-saffron`).
  Tailwind's own `indigo`, `teal` and `sky` palettes are cleared in that file so
  a stray `bg-indigo-600` fails loudly instead of quietly rendering a
  non-DSVV blue.
- **`src/types/database.ts` must be kept in step with `../supabase/schema.sql`.**
  It is what makes every Supabase query type-checked.
- Only the Supabase **anon** key belongs in `.env`. Security is enforced by Row
  Level Security in `schema.sql`, not by hiding keys.
- **Media lives in Supabase Storage**, in a public bucket called `media` created
  by `schema.sql`. Public means readable by URL (the mobile app has no login);
  every write is restricted to a signed-in admin by the storage policies in the
  same file. `src/lib/storage.ts` compresses images to WebP in the browser
  before upload — roughly 200 KB per photo plus a 400px thumbnail — because the
  free tier allows 1 GB of storage and 5 GB of egress per month. **Never upload
  video files**; `video_url` holds a YouTube link.
