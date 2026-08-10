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
