import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  CircleHelp,
  GitFork,
  Loader2,
  MapPinned,
  Plus,
  RotateCcw,
  Signpost,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { fetchCampusPaths } from '@/lib/campus-paths'
import { fetchBuildings } from '@/lib/buildings'
import {
  createSign,
  deleteSign,
  fetchEventPoints,
  fetchJunctionTotals,
  fetchPlaceNames,
  fetchSigns,
  type EventPoint,
} from '@/lib/wayfinding'
import {
  analyseJunctions,
  signEffect,
  totalsNear,
  MIN_PASSES,
  type Junction,
  type JunctionTotal,
  type SignEffect,
} from '@/lib/wayfinding-analysis'
import { haversineMetres, type LngLat } from '@/lib/geo'
import { formatNumber } from '@/lib/format'
import { useToast } from '@/lib/toast-context'
import { missingMapEnv } from '@/lib/env'
import { useCampusIntelligence } from '@/hooks/useCampusIntelligence'
import type { Building, JunctionSign, PathPoints } from '@/types/database'
import { MigrationNotice } from '@/components/MigrationNotice'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { StatCard, StatCardSkeleton } from '@/components/StatCard'
import { INPUT_CLASSES } from '@/components/form/Field'

const WayfindingMap = lazy(() =>
  import('@/components/wayfinding/WayfindingMap').then((module) => ({ default: module.WayfindingMap })),
)

const RANGES = [
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
  { days: 180, label: 'Last 180 days' },
] as const

/** How far back "before the sign" looks. */
const BEFORE_DAYS = 90

const percent = (value: number) => `${Math.round(value * 100)}%`

function todayInput(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/**
 * Where visitors take wrong turns.
 *
 * Every guided walk reports each junction it passes and whether the walker
 * took the right branch; this page totals them. A junction is flagged only
 * when, with a 95% margin, its wrong-turn rate is above the campus's usual
 * rate — so a sign goes where it is needed, not where two people happened to
 * wander. Mark a sign when it goes up, and the page compares wrong turns
 * there before and after.
 */
export default function WayfindingPage() {
  const { show } = useToast()
  const campus = useCampusIntelligence()
  const [days, setDays] = useState<number>(90)

  const [totals, setTotals] = useState<JunctionTotal[] | null>(null)
  const [help, setHelp] = useState<EventPoint[]>([])
  const [reroutes, setReroutes] = useState<EventPoint[]>([])
  const [signs, setSigns] = useState<JunctionSign[]>([])
  const [effects, setEffects] = useState<Map<string, SignEffect>>(new Map())
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [paths, setPaths] = useState<PathPoints[]>([])
  const [buildings, setBuildings] = useState<Building[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ key: string; position: LngLat } | null>(null)
  const [signFor, setSignFor] = useState<Junction | null>(null)
  const [signDate, setSignDate] = useState(todayInput)
  const [signNote, setSignNote] = useState('')
  const [savingSign, setSavingSign] = useState(false)
  const [pendingSignDelete, setPendingSignDelete] = useState<JunctionSign | null>(null)

  // The places and paths once; the events for the range whenever it changes.
  useEffect(() => {
    if (campus !== 'ready') return
    let cancelled = false
    Promise.all([fetchPlaceNames(), fetchCampusPaths(), fetchBuildings(), fetchSigns()])
      .then(([placeNames, pathRows, buildingRows, signRows]) => {
        if (cancelled) return
        setNames(placeNames)
        setPaths(pathRows.filter((path) => path.is_active).map((path) => path.points))
        setBuildings(buildingRows)
        setSigns(signRows ?? [])
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not load the campus.')
      })
    return () => {
      cancelled = true
    }
  }, [campus])

  useEffect(() => {
    if (campus !== 'ready') {
      if (campus !== 'checking') setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const to = new Date()
    const from = new Date(to.getTime() - days * 86_400_000)
    Promise.all([fetchJunctionTotals(from, to), fetchEventPoints('help', from), fetchEventPoints('reroute', from)])
      .then(([junctionRows, helpRows, rerouteRows]) => {
        if (cancelled) return
        setTotals(junctionRows ?? [])
        setHelp(helpRows ?? [])
        setReroutes(rerouteRows ?? [])
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not load wrong turns.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [campus, days])

  // Each sign's before and after, from the junction totals either side of
  // the day it went up.
  useEffect(() => {
    if (campus !== 'ready' || signs.length === 0) return
    let cancelled = false
    const now = new Date()
    Promise.all(
      signs.map(async (sign) => {
        const installed = new Date(`${sign.installed_on}T00:00:00`)
        const position: LngLat = [sign.longitude, sign.latitude]
        const [before, after] = await Promise.all([
          fetchJunctionTotals(new Date(installed.getTime() - BEFORE_DAYS * 86_400_000), installed),
          fetchJunctionTotals(installed, now),
        ])
        return [sign.id, signEffect(totalsNear(before ?? [], position), totalsNear(after ?? [], position))] as const
      }),
    )
      .then((entries) => {
        if (!cancelled) setEffects(new Map(entries))
      })
      .catch(() => {
        // The signs still list; only their verdicts are missing.
      })
    return () => {
      cancelled = true
    }
  }, [campus, signs])

  const report = useMemo(() => analyseJunctions(totals ?? []), [totals])
  const flagged = report.junctions.filter((junction) => junction.flagged)
  const listed = report.junctions.filter((junction) => junction.flagged || junction.passes >= MIN_PASSES)

  const nearestBuilding = (position: LngLat): string | null => {
    let best: { name: string; metres: number } | null = null
    for (const building of buildings) {
      const metres = haversineMetres(position, [building.longitude, building.latitude])
      if (metres <= 150 && (!best || metres < best.metres)) best = { name: building.name, metres }
    }
    return best ? `near ${best.name}` : null
  }

  async function saveSign() {
    if (!signFor) return
    setSavingSign(true)
    try {
      const created = await createSign({
        latitude: signFor.position[1],
        longitude: signFor.position[0],
        installed_on: signDate,
        note: signNote.trim() || null,
      })
      setSigns((current) => [created, ...current])
      setSignFor(null)
      setSignNote('')
      show('Sign recorded. Its effect shows here once enough walks have passed it.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not save the sign.', 'error')
    } finally {
      setSavingSign(false)
    }
  }

  async function removeSign() {
    const sign = pendingSignDelete
    if (!sign) return
    try {
      await deleteSign(sign.id)
      setSigns((current) => current.filter((row) => row.id !== sign.id))
      setPendingSignDelete(null)
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not delete it.', 'error')
    }
  }

  function showJunction(junction: Junction) {
    setSelectedKey(junction.key)
    setFocus({ key: `${junction.key}:${Date.now()}`, position: junction.position })
  }

  if (campus === 'missing') {
    return (
      <div>
        <h1 className="text-2xl">Wrong turns</h1>
        <div className="mt-6">
          <MigrationNotice feature="wrong-turn reports" />
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Wrong turns</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Where visitors on a guided walk took the wrong branch, reroute or open Help — so signs
            go where they are needed. Recorded anonymously: a junction and whether the turn was
            right, never who.
          </p>
        </div>
        <div role="radiogroup" aria-label="Date range" className="flex rounded-xl bg-paper p-1">
          {RANGES.map((range) => (
            <button
              key={range.days}
              type="button"
              role="radio"
              aria-checked={days === range.days}
              onClick={() => setDays(range.days)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                days === range.days ? 'bg-white text-ink shadow-soft' : 'text-muted hover:text-ink'
              }`}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{error}</p>
        </div>
      )}

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          <SkeletonGroup label="Loading" className="contents">
            {[0, 1, 2, 3].map((index) => (
              <StatCardSkeleton key={index} />
            ))}
          </SkeletonGroup>
        ) : (
          <>
            <StatCard icon={GitFork} label="Junctions passed" value={report.passes} hint="On guided walks" tone="bg-teal/10 text-teal" />
            <StatCard
              icon={TriangleAlert}
              label="Wrong turns"
              value={report.wrong}
              hint={report.passes > 0 ? `${percent(report.campusRate)} of turns` : 'No walks yet'}
              tone="bg-clay/10 text-clay"
            />
            <StatCard icon={RotateCcw} label="Reroutes" value={reroutes.length} hint="Walkers who left the route" tone="bg-sky/10 text-sky" />
            <StatCard icon={CircleHelp} label="Help opened" value={help.length} hint="On campus" tone="bg-accent-lt text-accent" />
          </>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="overflow-hidden rounded-card bg-white shadow-soft">
            <div className="h-[520px] w-full">
              {missingMapEnv.length > 0 ? (
                <p className="p-5 text-sm text-muted">Add VITE_MAPBOX_TOKEN to show the map.</p>
              ) : (
                <Suspense fallback={<Skeleton className="h-[520px] rounded-none" />}>
                  <WayfindingMap
                    paths={paths}
                    junctions={report.junctions}
                    selectedKey={selectedKey}
                    onSelect={(key) => {
                      const junction = report.junctions.find((entry) => entry.key === key)
                      if (junction) showJunction(junction)
                    }}
                    help={help}
                    reroutes={reroutes}
                    signs={signs.map((sign) => ({ id: sign.id, position: [sign.longitude, sign.latitude] }))}
                    focus={focus}
                  />
                </Suspense>
              )}
            </div>
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted" aria-label="Map key">
            <li className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-leaf" aria-hidden />
              Few wrong turns
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-clay" aria-hidden />
              Many — bigger circle, more walks
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-full border-2 border-clay" aria-hidden />
              Flagged
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-sky" aria-hidden />
              Reroute
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-4 rounded-full bg-hostel/60" aria-hidden />
              Help opened (haze)
            </li>
          </ul>
        </div>

        <section className="rounded-card bg-white shadow-soft lg:col-span-2">
          <header className="border-b border-line px-5 py-4">
            <h2 className="text-base">Junctions to look at</h2>
            <p className="mt-0.5 text-sm text-muted">
              {flagged.length > 0
                ? `${flagged.length} ${flagged.length === 1 ? 'junction is' : 'junctions are'} clearly worse than the campus average of ${percent(report.campusRate)}.`
                : `Junctions with at least ${MIN_PASSES} walks, worst first. None is clearly worse than the rest yet.`}
            </p>
          </header>

          {loading ? (
            <div className="p-5">
              <Skeleton className="h-40 rounded-card" />
            </div>
          ) : listed.length === 0 ? (
            <EmptyState
              icon={Signpost}
              title="Not enough guided walks yet"
              description="Junctions appear once visitors have walked past them on guided routes. With the new app in visitors’ hands, check back in a few weeks."
            />
          ) : (
            <ul className="max-h-[470px] divide-y divide-line overflow-y-auto">
              {listed.map((junction) => {
                const place = nearestBuilding(junction.position)
                return (
                  <li
                    key={junction.key}
                    className={`px-5 py-3 ${junction.key === selectedKey ? 'bg-brand/5' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {percent(junction.interval.rate)} wrong turns
                          {junction.flagged && (
                            <span className="ml-2 rounded-full bg-clay/10 px-2 py-0.5 text-[11px] font-medium text-clay">
                              Needs a sign
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {formatNumber(junction.wrong)} of {formatNumber(junction.passes)} walks · likely{' '}
                          {percent(junction.interval.low)}–{percent(junction.interval.high)}
                          {place ? ` · ${place}` : ''}
                        </p>
                        {junction.topDestination && (
                          <p className="mt-0.5 text-xs text-muted">
                            Most who went wrong were heading to{' '}
                            {names.get(junction.topDestination) ?? 'a place since removed'}.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => showJunction(junction)}
                        className="shrink-0 rounded-lg p-1.5 text-muted transition hover:bg-paper hover:text-ink"
                        aria-label="Show on the map"
                      >
                        <MapPinned className="size-4" aria-hidden />
                      </button>
                    </div>

                    {signFor?.key === junction.key ? (
                      <div className="mt-3 space-y-2 rounded-xl bg-paper p-3">
                        <label className="block text-xs font-medium">
                          Put up on
                          <input
                            type="date"
                            value={signDate}
                            max={todayInput()}
                            onChange={(event) => setSignDate(event.target.value)}
                            className={`${INPUT_CLASSES} mt-1`}
                          />
                        </label>
                        <label className="block text-xs font-medium">
                          What it says (optional)
                          <input
                            type="text"
                            value={signNote}
                            maxLength={140}
                            onChange={(event) => setSignNote(event.target.value)}
                            placeholder="← Library · Chaitanya Bhawan →"
                            className={`${INPUT_CLASSES} mt-1`}
                          />
                        </label>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setSignFor(null)}
                            className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium transition hover:bg-paper"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void saveSign()}
                            disabled={savingSign || signDate === ''}
                            className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-2 disabled:opacity-55"
                          >
                            {savingSign && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                            Record the sign
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSignFor(junction)
                          setSignDate(todayInput())
                          setSignNote('')
                        }}
                        className="mt-2 flex items-center gap-1.5 text-xs font-medium text-brand underline-offset-2 hover:underline"
                      >
                        <Plus className="size-3.5" aria-hidden />
                        A sign was put up here
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-card bg-white shadow-soft">
        <header className="border-b border-line px-5 py-4">
          <h2 className="text-base">Did the signs help?</h2>
          <p className="mt-0.5 text-sm text-muted">
            Wrong turns within 8 m of each sign in the {BEFORE_DAYS} days before it went up, against
            every day since. “Fewer wrong turns” means the drop is too big to be chance (p &lt; 0.05).
          </p>
        </header>
        {signs.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted">
            No signs recorded yet. When one goes up at a flagged junction, record it above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">Put up</th>
                  <th className="px-5 py-2.5 font-medium">Sign</th>
                  <th className="px-5 py-2.5 font-medium">Before</th>
                  <th className="px-5 py-2.5 font-medium">After</th>
                  <th className="px-5 py-2.5 font-medium">Verdict</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {signs.map((sign) => {
                  const effect = effects.get(sign.id)
                  return (
                    <tr key={sign.id}>
                      <td className="tabular px-5 py-3 whitespace-nowrap">{sign.installed_on}</td>
                      <td className="px-5 py-3">{sign.note ?? '—'}</td>
                      <td className="tabular px-5 py-3 whitespace-nowrap">
                        {effect ? `${percent(effect.before.rate)} of ${effect.before.passes}` : '…'}
                      </td>
                      <td className="tabular px-5 py-3 whitespace-nowrap">
                        {effect ? `${percent(effect.after.rate)} of ${effect.after.passes}` : '…'}
                      </td>
                      <td className="px-5 py-3">{effect ? <Verdict effect={effect} /> : '…'}</td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPendingSignDelete(sign)}
                          className="rounded-lg p-1.5 text-muted transition hover:bg-clay/10 hover:text-clay"
                          aria-label="Delete this sign record"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={pendingSignDelete !== null}
        title="Delete this sign record?"
        description="Only the record goes — nothing about the walks changes. Its before-and-after comparison disappears."
        confirmLabel="Delete"
        onConfirm={() => void removeSign()}
        onCancel={() => setPendingSignDelete(null)}
      />
    </div>
  )
}

function Verdict({ effect }: { effect: SignEffect }) {
  const styles = {
    better: 'bg-teal/10 text-teal',
    worse: 'bg-clay/10 text-clay',
    'no-change': 'bg-muted/10 text-muted',
    'too-early': 'bg-accent-lt text-accent',
  } as const
  const words = {
    better: 'Fewer wrong turns',
    worse: 'More wrong turns',
    'no-change': 'No clear change',
    'too-early': 'Too early to tell',
  } as const
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${styles[effect.verdict]}`}
      title={effect.verdict === 'too-early' ? 'Needs 20 walks past it on each side of the date' : `p = ${effect.p.toFixed(3)}`}
    >
      {words[effect.verdict]}
    </span>
  )
}
