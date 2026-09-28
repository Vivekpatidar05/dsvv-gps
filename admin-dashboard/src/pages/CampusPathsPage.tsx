import { useCallback, useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Pencil, Route, TriangleAlert, Undo2, X } from 'lucide-react'
import {
  createCampusPath,
  deleteCampusPath,
  deletePathRecording,
  dismissSuggestion,
  fetchCampusPaths,
  fetchDismissedSuggestions,
  fetchPathRecordings,
  countGuidedWalks,
  fetchPathWalkStats,
  fetchSharedWalks,
  formatMetres,
  pathLengthMetres,
  updateCampusPath,
  type PathWalkStat,
  type SharedWalk,
} from '@/lib/campus-paths'
import { fetchBuildings } from '@/lib/buildings'
import { parseOutline } from '@/lib/outline'
import { anchorEdits, findIslands, findLooseEnds, joinEdits, type LooseEnd } from '@/lib/path-network'
import { suggestPaths, type Suggestion } from '@/lib/path-suggestions'
import { MIN_WALKS_TO_JUDGE, pathUsage, STALE_DAYS } from '@/lib/path-usage'
import { formatRelativeTime } from '@/lib/format'
import { useToast } from '@/lib/toast-context'
import { useCampusIntelligence } from '@/hooks/useCampusIntelligence'
import type { Building, CampusPath, PathPoints, PathRecording } from '@/types/database'
import { PathMap } from '@/components/PathMap'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { MigrationNotice } from '@/components/MigrationNotice'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { PathListItem, type PathFlag } from '@/components/paths/PathListItem'
import { NetworkCheck } from '@/components/paths/NetworkCheck'
import { SuggestionsPanel } from '@/components/paths/SuggestionsPanel'

/** Shared walks are kept for 30 days (see guard_walk_trace_flood). */
const WALK_DAYS = 30
/** Walks matched in one go; the busiest weeks are well under this. */
const MAX_WALKS_MATCHED = 1500

/**
 * Draw the campus's own footpaths on satellite imagery.
 *
 * This exists because OpenStreetMap has no paths inside DSVV, so Mapbox routes
 * a visitor out to the public road and back. What is drawn here becomes the
 * network the mobile app routes on.
 *
 * Deliberately line-based rather than node-and-edge: whoever maps the campus
 * draws lines that overlap at junctions, and the app works out the graph by
 * joining ends that nearly touch. Asking a non-technical person to place
 * nodes and connect edges by hand would make this unusable — so the network
 * check says plainly where lines that were meant to meet do not.
 */
export default function CampusPathsPage() {
  const { show } = useToast()
  const campus = useCampusIntelligence()

  const [paths, setPaths] = useState<CampusPath[]>([])
  const [recordings, setRecordings] = useState<PathRecording[]>([])
  const [buildings, setBuildings] = useState<Building[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  /** Null until loaded, or when migration 0007 is missing. */
  const [walks, setWalks] = useState<SharedWalk[] | null>(null)
  const [dismissed, setDismissed] = useState<PathPoints[]>([])
  const [walkStats, setWalkStats] = useState<PathWalkStat[] | null>(null)
  /** Guided walks in the stale-path window, counted up to MIN_WALKS_TO_JUDGE. */
  const [guidedWalks, setGuidedWalks] = useState(0)
  const [extrasError, setExtrasError] = useState<string | null>(null)

  const [drawing, setDrawing] = useState(false)
  const [draft, setDraft] = useState<PathPoints>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ key: string; points: PathPoints } | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<CampusPath | null>(null)
  const [pendingPublish, setPendingPublish] = useState<Suggestion | null>(null)
  const [publishing, setPublishing] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [pathRows, recordingRows, buildingRows] = await Promise.all([
        fetchCampusPaths(),
        fetchPathRecordings(),
        fetchBuildings(),
      ])
      setPaths(pathRows)
      setRecordings(recordingRows)
      setBuildings(buildingRows)
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the path network.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Shared walks, turned-down suggestions and path usage: migration 0007.
  useEffect(() => {
    if (campus !== 'ready') return
    let cancelled = false
    const now = Date.now()
    Promise.all([
      fetchSharedWalks(new Date(now - WALK_DAYS * 86_400_000)),
      fetchDismissedSuggestions(),
      fetchPathWalkStats(new Date(now - STALE_DAYS * 86_400_000)),
      countGuidedWalks(new Date(now - STALE_DAYS * 86_400_000), MIN_WALKS_TO_JUDGE),
    ])
      .then(([walkRows, dismissedRows, stats, walkCount]) => {
        if (cancelled) return
        setWalks(walkRows)
        setDismissed(dismissedRows ?? [])
        setWalkStats(stats)
        setGuidedWalks(walkCount ?? 0)
        setExtrasError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setExtrasError(caught instanceof Error ? caught.message : 'Could not load shared walks.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [campus])

  const selected = useMemo(
    () => paths.find((path) => path.id === selectedId) ?? null,
    [paths, selectedId],
  )

  const totalMetres = useMemo(
    () => paths.reduce((sum, path) => sum + pathLengthMetres(path.points), 0),
    [paths],
  )

  /** What visitors are routed on: active paths, in the order the app reads them. */
  const routed = useMemo(
    () => paths.filter((path) => path.is_active).map((path) => ({ id: path.id, points: path.points })),
    [paths],
  )
  const looseEnds = useMemo(() => findLooseEnds(routed), [routed])
  const islands = useMemo(() => findIslands(routed), [routed])

  /** Footprints, so a walk through a building is not taken for a path. */
  const outlines = useMemo(
    () =>
      buildings.flatMap((building) => {
        const ring = parseOutline(building.outline)
        return ring ? [ring] : []
      }),
    [buildings],
  )
  const suggestionReport = useMemo(() => {
    if (!walks) return null
    const recent = walks.slice(0, MAX_WALKS_MATCHED)
    return {
      ...suggestPaths({
        paths: routed,
        walks: recent.map((walk) => ({ id: walk.id, points: walk.points, recordedAt: walk.recorded_at })),
        dismissed,
        outlines,
      }),
      limited: walks.length > recent.length,
    }
  }, [walks, routed, dismissed, outlines])
  const suggestions = useMemo(() => suggestionReport?.suggestions ?? [], [suggestionReport])

  const usage = useMemo(
    () => (walkStats ? pathUsage(paths, walkStats, guidedWalks, new Date()) : null),
    [paths, walkStats, guidedWalks],
  )

  const mapBuildings = useMemo(
    () =>
      buildings.map((building) => ({
        id: building.id,
        name: building.name,
        latitude: building.latitude,
        longitude: building.longitude,
      })),
    [buildings],
  )
  const mapLooseEnds = useMemo(
    () => looseEnds.map((end) => ({ key: end.key, from: end.position, to: end.target.position })),
    [looseEnds],
  )

  const labelOf = useCallback(
    (pathId: string) => {
      const index = paths.findIndex((path) => path.id === pathId)
      if (index === -1) return 'A path'
      return paths[index].name ?? `Path ${index + 1}`
    },
    [paths],
  )

  function handleMapClick(point: [number, number]) {
    if (!drawing) return
    setDraft((current) => [...current, point])
  }

  function replacePath(updated: CampusPath) {
    setPaths((current) => current.map((row) => (row.id === updated.id ? updated : row)))
  }

  async function saveDraft() {
    if (draft.length < 2) {
      show('A path needs at least two points.', 'error')
      return
    }

    setSaving(true)
    try {
      const created = await createCampusPath({ points: draft })
      setPaths((current) => [...current, created])
      setDraft([])
      setDrawing(false)
      show(`Path saved — ${formatMetres(pathLengthMetres(created.points))}.`)
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not save the path.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggleFlag(path: CampusPath, field: PathFlag) {
    try {
      replacePath(await updateCampusPath(path.id, { [field]: !(path[field] ?? false) }))
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not update the path.', 'error')
    }
  }

  async function setSurface(path: CampusPath, surface: string | null) {
    // Steps are never step-free: marking them so keeps wheelchair routes off
    // this path in the same click, rather than relying on someone to notice.
    const changes: Partial<CampusPath> =
      surface === 'steps' && path.is_accessible ? { surface, is_accessible: false } : { surface }
    try {
      replacePath(await updateCampusPath(path.id, changes))
      if (changes.is_accessible === false) show('Marked as steps — and so no longer step-free.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not update the path.', 'error')
    }
  }

  async function handleDelete() {
    if (!pendingDelete) return
    try {
      await deleteCampusPath(pendingDelete.id)
      setPaths((current) => current.filter((row) => row.id !== pendingDelete.id))
      if (selectedId === pendingDelete.id) setSelectedId(null)
      show('Path deleted.')
      setPendingDelete(null)
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not delete the path.', 'error')
    }
  }

  async function publishRecording(recording: PathRecording) {
    try {
      const created = await createCampusPath({
        points: recording.points,
        name: recording.label,
      })
      await deletePathRecording(recording.id)
      setPaths((current) => [...current, created])
      setRecordings((current) => current.filter((row) => row.id !== recording.id))
      show('Recording published as a campus path.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not publish the recording.', 'error')
    }
  }

  async function discardRecording(recording: PathRecording) {
    try {
      await deletePathRecording(recording.id)
      setRecordings((current) => current.filter((row) => row.id !== recording.id))
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not discard it.', 'error')
    }
  }

  /** Writes edits to existing lines one at a time, keeping the page in step. */
  async function applyEdits(edits: { id: string; points: PathPoints }[]) {
    for (const edit of edits) replacePath(await updateCampusPath(edit.id, { points: edit.points }))
  }

  async function joinLooseEnd(end: LooseEnd) {
    try {
      await applyEdits(joinEdits(routed, end))
      show('Joined — routes now cross here.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not join the paths.', 'error')
    }
  }

  async function publishSuggestion() {
    const suggestion = pendingPublish
    if (!suggestion) return
    setPublishing(true)
    try {
      // The ends were placed on the side of other lines; give those lines a
      // vertex there so every version of the app joins them.
      await applyEdits(anchorEdits(routed, suggestion.points))
      // Nobody has checked this walked line for steps or lights yet, so it
      // claims neither until someone does: a wheelchair route or a night
      // walk must not be sent across a lawn on a guess.
      const created = await createCampusPath({
        points: suggestion.points,
        name: 'Walked path (suggested)',
        is_accessible: false,
        is_lit: false,
      })
      setPaths((current) => [...current, created])
      setSelectedSuggestionId(null)
      setSelectedId(created.id)
      setPendingPublish(null)
      show('Published. Mark it step-free or lit below if it is.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not publish the path.', 'error')
    } finally {
      setPublishing(false)
    }
  }

  async function turnDown(suggestion: Suggestion) {
    try {
      await dismissSuggestion(suggestion.points)
      setDismissed((current) => [...current, suggestion.points])
      if (selectedSuggestionId === suggestion.id) setSelectedSuggestionId(null)
      show('It will not be suggested again.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not save that.', 'error')
    }
  }

  function showSuggestion(suggestion: Suggestion) {
    setSelectedSuggestionId(suggestion.id)
    setSelectedId(null)
    setFocus({ key: `suggestion:${suggestion.id}`, points: suggestion.points })
  }

  function selectPath(id: string) {
    setSelectedId(id)
    setSelectedSuggestionId(null)
  }

  function staleText(path: CampusPath): string | null {
    if (!usage?.stale.has(path.id)) return null
    const last = usage.lastWalked.get(path.id)
    return last
      ? `Not walked in ${STALE_DAYS} days — last ${formatRelativeTime(last)}. Is it still open?`
      : `No guided walk has used it in ${STALE_DAYS} days. Is it still open?`
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Campus paths</h1>
          <p className="mt-1 text-sm text-muted">
            {loading
              ? 'Loading…'
              : `${paths.length} ${paths.length === 1 ? 'path' : 'paths'} · ${formatMetres(totalMetres)} mapped`}
          </p>
        </div>

        {drawing ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDraft((current) => current.slice(0, -1))}
              disabled={draft.length === 0}
              className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium transition hover:bg-paper disabled:opacity-50"
            >
              <Undo2 className="size-4" aria-hidden />
              Undo point
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawing(false)
                setDraft([])
              }}
              className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium transition hover:bg-paper"
            >
              <X className="size-4" aria-hidden />
              Cancel
            </button>
            <button
              type="button"
              onClick={saveDraft}
              disabled={draft.length < 2 || saving}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2 disabled:opacity-55"
            >
              <Check className="size-4" aria-hidden />
              {saving ? 'Saving…' : `Save path (${draft.length} points)`}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDrawing(true)
              setSelectedId(null)
              setSelectedSuggestionId(null)
            }}
            className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2"
          >
            <Pencil className="size-4" aria-hidden />
            Draw a path
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load the path network</p>
            <p className="mt-0.5 text-clay/85">{error}</p>
            <p className="mt-1.5 text-clay/85">
              If this mentions a missing table, re-run{' '}
              <code className="font-mono text-xs">supabase/schema.sql</code> — the path tables
              were added to it recently.
            </p>
          </div>
        </div>
      )}

      {drawing && (
        <div className="mt-6 rounded-card border border-accent/25 bg-accent-lt px-4 py-3 text-sm">
          <p className="font-medium">Click along the path to trace it.</p>
          <p className="mt-0.5 text-muted">
            Follow what you can see on the ground. Where two paths meet, click close to the
            existing line — the app joins ends within 6 m, and the network check below points out
            any that stop further off.
          </p>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="overflow-hidden rounded-card bg-white shadow-soft">
            <div className="h-[560px] w-full">
              {loading ? (
                <SkeletonGroup label="Loading map">
                  <Skeleton className="h-[560px] rounded-none" />
                </SkeletonGroup>
              ) : (
                <PathMap
                  paths={paths}
                  draft={draft}
                  drawing={drawing}
                  selectedId={selectedId}
                  onMapClick={handleMapClick}
                  onSelectPath={selectPath}
                  buildings={mapBuildings}
                  staleIds={usage?.stale}
                  suggestions={suggestions}
                  selectedSuggestionId={selectedSuggestionId}
                  onSelectSuggestion={(id) => {
                    const suggestion = suggestions.find((entry) => entry.id === id)
                    if (suggestion) showSuggestion(suggestion)
                  }}
                  looseEnds={mapLooseEnds}
                  focus={focus}
                />
              )}
            </div>
          </div>
          <MapLegend shadeFlags={campus === 'ready'} />
        </div>

        <div className="space-y-6">
          {campus === 'missing' && (
            <MigrationNotice feature="shade and shelter marks, suggested paths and path usage" compact />
          )}
          {extrasError && (
            <p role="alert" className="rounded-card bg-clay/8 px-4 py-3 text-sm text-clay">
              Could not load shared walks: {extrasError}
            </p>
          )}

          {!loading && !error && (
            <NetworkCheck
              looseEnds={looseEnds}
              islands={islands}
              nameOf={labelOf}
              onShow={(points, key) => setFocus({ key: `loose:${key}`, points })}
              onJoin={joinLooseEnd}
            />
          )}

          {suggestionReport && (
            <SuggestionsPanel
              suggestions={suggestions}
              walksChecked={Math.min(walks?.length ?? 0, MAX_WALKS_MATCHED)}
              limited={suggestionReport.limited}
              selectedId={selectedSuggestionId}
              onSelect={showSuggestion}
              onPublish={setPendingPublish}
              onDismiss={(suggestion) => void turnDown(suggestion)}
            />
          )}

          {recordings.length > 0 && (
            <section className="rounded-card border border-accent/25 bg-white shadow-soft">
              <header className="border-b border-line px-5 py-4">
                <h2 className="text-base">Walked recordings</h2>
                <p className="mt-0.5 text-sm text-muted">
                  GPS traces from the mobile app, waiting to be published.
                </p>
              </header>
              <ul className="divide-y divide-line">
                {recordings.map((recording) => (
                  <li key={recording.id} className="px-5 py-3">
                    <p className="text-sm font-medium">
                      {recording.label ?? 'Untitled walk'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {recording.points.length} points ·{' '}
                      {formatMetres(recording.distance_metres ?? pathLengthMetres(recording.points))}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => publishRecording(recording)}
                        className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-2"
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        onClick={() => discardRecording(recording)}
                        className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium transition hover:bg-paper"
                      >
                        Discard
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* The recorder is deliberately unreachable from the app's own
              menus — it is a survey tool, not a visitor feature, and a
              wandering visitor should never find it. Scanning this is the way
              in, which also means whoever is mapping does not have to type a
              URL on a phone while standing in a field. */}
          <section className="rounded-card border border-brand/15 bg-white shadow-soft">
            <header className="border-b border-line px-5 py-4">
              <h2 className="text-base">Map a path on foot</h2>
              <p className="mt-0.5 text-sm text-muted">
                For walkways the satellite cannot see — under trees, or covered.
              </p>
            </header>
            <div className="flex items-center gap-4 p-5">
              <div className="shrink-0 rounded-xl border border-line p-2">
                <QRCodeSVG
                  value="dsvvgps://record"
                  size={92}
                  level="H"
                  marginSize={0}
                  bgColor="#FFFFFF"
                  fgColor="#282D24"
                  title="Open the path recorder"
                />
              </div>
              <ol className="min-w-0 flex-1 space-y-1.5 text-sm text-muted">
                <li>1. Open DSVV GPS, tap <span className="font-medium text-ink">Scan QR</span></li>
                <li>2. Scan this code</li>
                <li>3. Walk the path, then <span className="font-medium text-ink">Send</span></li>
                <li>4. It appears here to publish</li>
              </ol>
            </div>
          </section>

          <section className="rounded-card bg-white shadow-soft">
            <header className="border-b border-line px-5 py-4">
              <h2 className="text-base">Paths</h2>
              <p className="mt-0.5 text-sm text-muted">
                Click a line on the map to select it.
                {usage && !usage.judged && usage.allWalks > 0 &&
                  ` Paths nobody walks are flagged once more guided walks have been taken (${usage.allWalks} so far in ${STALE_DAYS} days).`}
              </p>
            </header>

            {paths.length === 0 && !loading ? (
              <div className="px-5 py-10 text-center">
                <Route className="mx-auto size-8 text-muted" aria-hidden />
                <p className="mt-3 text-sm font-medium">No paths yet</p>
                <p className="mt-1 text-sm text-muted">
                  Trace the walkways between buildings so the app can route visitors along them
                  instead of the public road.
                </p>
              </div>
            ) : (
              <ul className="max-h-[480px] divide-y divide-line overflow-y-auto">
                {paths.map((path, index) => (
                  <PathListItem
                    key={path.id}
                    path={path}
                    label={path.name ?? `Path ${index + 1}`}
                    active={path.id === selectedId}
                    shadeFlags={campus === 'ready'}
                    staleSince={staleText(path)}
                    onSelect={() => {
                      selectPath(path.id)
                      setFocus({ key: `path:${path.id}:${Date.now()}`, points: path.points })
                    }}
                    onToggle={(flag) => void toggleFlag(path, flag)}
                    onSurface={(surface) => void setSurface(path, surface)}
                    onDelete={() => setPendingDelete(path)}
                  />
                ))}
              </ul>
            )}
          </section>

          {selected && (
            <p className="text-xs text-muted">
              Selected path has {selected.points.length} points. Delete and redraw it to change
              its shape.
            </p>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this path?"
        description="Routes that used it will be recalculated along whatever is left. This cannot be undone."
        confirmLabel="Delete path"
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={pendingPublish !== null}
        tone="primary"
        busy={publishing}
        title="Publish this path?"
        description={`It becomes part of the network the app routes visitors on${
          pendingPublish ? ` — ${formatMetres(pendingPublish.metres)}, walked ${pendingPublish.walks} times` : ''
        }. It is marked as having steps and unlit until you check it; change either below.`}
        confirmLabel="Publish path"
        onConfirm={() => void publishSuggestion()}
        onCancel={() => !publishing && setPendingPublish(null)}
      />
    </div>
  )
}

function MapLegend({ shadeFlags }: { shadeFlags: boolean }) {
  const item = 'flex items-center gap-1.5'
  const swatch = 'inline-block h-1 w-5 rounded-full'
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-muted" aria-label="Map key">
      <li className={item}>
        <span className={`${swatch} bg-brand-2`} aria-hidden />
        Path
      </li>
      {shadeFlags && (
        <>
          <li className={item}>
            <span className={`${swatch} bg-sky`} aria-hidden />
            Covered
          </li>
          <li className={item}>
            <span className={`${swatch} bg-leaf`} aria-hidden />
            Tree-lined
          </li>
          <li className={item}>
            <span className={`${swatch} border-t-2 border-dashed border-hostel`} aria-hidden />
            Suggested from walks
          </li>
        </>
      )}
      <li className={item}>
        <span className="inline-block size-2.5 rounded-full border-2 border-clay bg-white" aria-hidden />
        Loose end
      </li>
    </ul>
  )
}
