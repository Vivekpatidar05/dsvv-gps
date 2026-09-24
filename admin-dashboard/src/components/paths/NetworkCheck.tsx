import { useState } from 'react'
import { CircleCheck, Link2, Loader2, MapPinned, Unlink } from 'lucide-react'
import { formatMetres } from '@/lib/campus-paths'
import type { Island, LooseEnd } from '@/lib/path-network'

/**
 * Where the drawn network is not joined up, judged by the rules the app
 * routes by. A loose end can be joined with one click: the line is carried
 * on to the other and both get a vertex where they meet. A part nothing
 * reaches needs a person — usually one short line drawn across the gap.
 */
export function NetworkCheck({
  looseEnds,
  islands,
  nameOf,
  onShow,
  onJoin,
}: {
  looseEnds: LooseEnd[]
  islands: Island[]
  nameOf: (pathId: string) => string
  onShow: (points: [number, number][], key: string) => void
  onJoin: (end: LooseEnd) => Promise<void>
}) {
  const [joining, setJoining] = useState<string | null>(null)
  const clean = looseEnds.length === 0 && islands.length === 0

  async function join(end: LooseEnd) {
    setJoining(end.key)
    try {
      await onJoin(end)
    } finally {
      setJoining(null)
    }
  }

  return (
    <section className={`rounded-card bg-white shadow-soft ${clean ? '' : 'border border-clay/25'}`}>
      <header className="border-b border-line px-5 py-4">
        <h2 className="text-base">Network check</h2>
        <p className="mt-0.5 text-sm text-muted">
          Whether visitors can walk from every path to every other, the way the app joins them.
        </p>
      </header>

      {clean ? (
        <p className="flex items-center gap-2 px-5 py-4 text-sm text-teal">
          <CircleCheck className="size-4 shrink-0" aria-hidden />
          Every path is joined to the rest.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {islands.map((island) => (
            <li key={island.pathIds.join()} className="px-5 py-3">
              <p className="flex items-start gap-2 text-sm font-medium text-clay">
                <Unlink className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  Cut off: {island.pathIds.map(nameOf).join(', ')}
                </span>
              </p>
              <p className="mt-1 text-xs text-muted">
                No route reaches {island.pathIds.length === 1 ? 'it' : 'them'} — the nearest
                other path is {formatMetres(island.gapMetres)} away. Join a loose end below, or
                draw a short path across the gap.
              </p>
            </li>
          ))}

          {looseEnds.map((end) => (
            <li key={end.key} className="px-5 py-3">
              <p className="text-sm font-medium">
                {nameOf(end.pathId)} stops {formatMetres(end.metres)} short
                {end.target.pathId === end.pathId ? ' of itself' : ` of ${nameOf(end.target.pathId)}`}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Joining carries the line on to the other and adds a junction there. Leave it if
                the path really ends here.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => void join(end)}
                  disabled={joining !== null}
                  className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-2 disabled:opacity-55"
                >
                  {joining === end.key ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Link2 className="size-3.5" aria-hidden />
                  )}
                  Join
                </button>
                <button
                  type="button"
                  onClick={() => onShow([end.position, end.target.position], end.key)}
                  className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium transition hover:bg-paper"
                >
                  <MapPinned className="size-3.5" aria-hidden />
                  Show on map
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
