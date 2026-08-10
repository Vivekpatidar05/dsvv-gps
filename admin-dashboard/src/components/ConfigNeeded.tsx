import { KeyRound, TriangleAlert } from 'lucide-react'
import { Logo } from './Logo'

/**
 * Shown instead of the app when .env has not been filled in.
 *
 * Imports nothing from src/lib beyond the variable list, so it still renders
 * when the Supabase client cannot be constructed — which is exactly the
 * situation it exists to explain.
 */
export function ConfigNeeded({ missing }: { missing: string[] }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper px-5 py-10">
      <main className="w-full max-w-lg">
        <div className="overflow-hidden rounded-panel bg-white shadow-soft">
          <header className="bg-linear-to-r from-indigo to-indigo-2 px-6 py-7 sm:px-8">
            <Logo subtitle="Admin Dashboard" onDark />
          </header>

          <div className="px-6 py-7 sm:px-8">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-lt">
                <TriangleAlert className="size-5 text-saffron" aria-hidden />
              </span>
              <div>
                <h1 className="text-lg">Setup needed</h1>
                <p className="mt-1 text-sm text-muted">
                  The dashboard cannot start until these values are filled in.
                </p>
              </div>
            </div>

            <ul className="mt-6 space-y-2">
              {missing.map((name) => (
                <li
                  key={name}
                  className="flex items-center gap-2.5 rounded-xl border border-line bg-paper px-4 py-2.5"
                >
                  <KeyRound className="size-4 shrink-0 text-muted" aria-hidden />
                  <code className="font-mono text-sm">{name}</code>
                </li>
              ))}
            </ul>

            <ol className="mt-7 space-y-3 text-sm">
              <li className="flex gap-3">
                <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-indigo text-xs text-white">
                  1
                </span>
                <span>
                  Copy <code className="rounded bg-paper px-1.5 py-0.5 font-mono text-xs">
                    admin-dashboard/.env.example
                  </code>{' '}
                  to{' '}
                  <code className="rounded bg-paper px-1.5 py-0.5 font-mono text-xs">
                    admin-dashboard/.env
                  </code>
                </span>
              </li>
              <li className="flex gap-3">
                <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-indigo text-xs text-white">
                  2
                </span>
                <span>
                  Fill in each value. Every variable has a comment above it saying which page of
                  which dashboard to copy it from.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-indigo text-xs text-white">
                  3
                </span>
                <span>
                  Stop and restart <code className="rounded bg-paper px-1.5 py-0.5 font-mono text-xs">
                    npm run dev
                  </code>
                  . Vite only reads <code className="rounded bg-paper px-1.5 py-0.5 font-mono text-xs">
                    .env
                  </code>{' '}
                  when it starts, so editing it while the server runs changes nothing.
                </span>
              </li>
            </ol>
          </div>
        </div>
      </main>
    </div>
  )
}
