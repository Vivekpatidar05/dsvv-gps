import { Check, MapPin } from 'lucide-react'

/**
 * Temporary scaffold check — replaced by the router in the next step.
 *
 * It deliberately imports nothing from src/lib, so `npm run dev` works before
 * any account exists or any key is pasted into .env. What it proves: Tailwind
 * v4 compiles, the DSVV colour tokens resolve, Outfit and Inter loaded, and
 * lucide-react renders.
 */

const swatches = [
  { name: 'indigo', className: 'bg-indigo' },
  { name: 'indigo-2', className: 'bg-indigo-2' },
  { name: 'saffron', className: 'bg-saffron' },
  { name: 'teal', className: 'bg-teal' },
  { name: 'clay', className: 'bg-clay' },
  { name: 'sky', className: 'bg-sky' },
  { name: 'leaf', className: 'bg-leaf' },
  { name: 'hostel', className: 'bg-hostel' },
]

const ready = [
  'Vite + React + TypeScript',
  'Tailwind CSS v4 with the DSVV design tokens',
  'Supabase, Mapbox, Recharts, QR and icon libraries installed',
  'src/lib, src/types, src/pages, src/components in place',
  'supabase/schema.sql written, with row level security',
  'Media uploads on Supabase Storage, compressed in the browser',
]

export default function App() {
  return (
    <div className="min-h-dvh px-5 py-12 sm:px-8">
      <main className="mx-auto w-full max-w-2xl">
        <div className="overflow-hidden rounded-panel bg-white shadow-soft">
          <header className="bg-linear-to-r from-indigo to-indigo-2 px-6 py-7 sm:px-8">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-saffron">
                <MapPin className="size-5 text-white" strokeWidth={2.5} />
              </span>
              <div>
                <h1 className="font-heading text-xl font-semibold text-white">DSVV GPS</h1>
                <p className="text-sm text-white/70">Admin Dashboard</p>
              </div>
            </div>
          </header>

          <div className="px-6 py-7 sm:px-8">
            <h2 className="text-lg">Scaffold ready</h2>
            <p className="mt-1 text-sm text-muted">
              Setup is complete. Pages come next — starting with the login screen.
            </p>

            <ul className="mt-6 space-y-2.5">
              {ready.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-teal" strokeWidth={3} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 border-t border-line pt-6">
              <p className="text-xs font-medium tracking-wide text-muted uppercase">
                Design tokens
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {swatches.map((swatch) => (
                  <div key={swatch.name} className="text-center">
                    <div className={`size-11 rounded-xl ${swatch.className}`} />
                    <p className="mt-1.5 text-[11px] text-muted">{swatch.name}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          Dev Sanskriti Vishwavidyalaya, Haridwar
        </p>
      </main>
    </div>
  )
}
