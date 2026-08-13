import { useCallback, useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  Footprints,
  Lightbulb,
  Pencil,
  Route,
  Trash2,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react'
import {
  createCampusPath,
  deleteCampusPath,
  deletePathRecording,
  fetchCampusPaths,
  fetchPathRecordings,
  formatMetres,
  pathLengthMetres,
  updateCampusPath,
} from '@/lib/campus-paths'
import { fetchBuildings } from '@/lib/buildings'
import { useToast } from '@/lib/toast-context'
import type { Building, CampusPath, PathPoints, PathRecording } from '@/types/database'
import { PathMap } from '@/components/PathMap'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

/**
 * Draw the campus's own footpaths on satellite imagery.
 *
 * This exists because OpenStreetMap has no paths inside DSVV, so Mapbox routes
 * a visitor out to the public road and back. What is drawn here becomes the
 * network the mobile app routes on.
 *
 * Deliberately line-based rather than node-and-edge: whoever maps the campus
 * draws lines that overlap at junctions, and the app works out the graph by
 * joining endpoints that nearly touch. Asking a non-technical person to place
 * nodes and connect edges by hand would make this unusable.
 */
export default function CampusPathsPage() {
  const { show } = useToast()

  const [paths, setPaths] = useState<CampusPath[]>([])
  const [recordings, setRecordings] = useState<PathRecording[]>([])
  const [buildings, setBuildings] = useState<Building[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [drawing, setDrawing] = useState(false)
  const [draft, setDraft] = useState<PathPoints>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<CampusPath | null>(null)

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

  const selected = useMemo(
    () => paths.find((path) => path.id === selectedId) ?? null,
    [paths, selectedId],
  )

  const totalMetres = useMemo(
    () => paths.reduce((sum, path) => sum + pathLengthMetres(path.points), 0),
    [paths],
  )

  function handleMapClick(point: [number, number]) {
    if (!drawing) return
    setDraft((current) => [...current, point])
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

  async function toggleFlag(path: CampusPath, field: 'is_accessible' | 'is_lit') {
    try {
      const updated = await updateCampusPath(path.id, { [field]: !path[field] })
      setPaths((current) => current.map((row) => (row.id === path.id ? updated : row)))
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
              className="flex items-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2 disabled:opacity-55"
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
            }}
            className="flex items-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2"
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
        <div className="mt-6 rounded-card border border-saffron/25 bg-saffron-lt px-4 py-3 text-sm">
          <p className="font-medium">Click along the path to trace it.</p>
          <p className="mt-0.5 text-muted">
            Follow what you can see on the ground. Where two paths meet, click close to the
            existing line — the app joins ends that nearly touch, so junctions form themselves.
          </p>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="overflow-hidden rounded-card bg-white shadow-soft lg:col-span-2">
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
                onSelectPath={setSelectedId}
                buildings={buildings.map((building) => ({
                  id: building.id,
                  name: building.name,
                  latitude: building.latitude,
                  longitude: building.longitude,
                }))}
              />
            )}
          </div>
        </div>

        <div className="space-y-6">
          {recordings.length > 0 && (
            <section className="rounded-card border border-saffron/25 bg-white shadow-soft">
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
                        className="rounded-lg bg-indigo px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-2"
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
          <section className="rounded-card border border-indigo/15 bg-white shadow-soft">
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
                  fgColor="#241E5C"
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
              <ul className="max-h-[380px] divide-y divide-line overflow-y-auto">
                {paths.map((path, index) => {
                  const active = path.id === selectedId
                  return (
                    <li
                      key={path.id}
                      className={`px-5 py-3 transition ${active ? 'bg-indigo/5' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(path.id)}
                        className="flex w-full items-center justify-between gap-2 text-left"
                      >
                        <span className="text-sm font-medium">
                          {path.name ?? `Path ${index + 1}`}
                        </span>
                        <span className="text-xs text-muted">
                          {formatMetres(pathLengthMetres(path.points))}
                        </span>
                      </button>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleFlag(path, 'is_accessible')}
                          title="Step-free — usable by a wheelchair"
                          className={`flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition ${
                            path.is_accessible
                              ? 'bg-teal/10 text-teal'
                              : 'bg-muted/10 text-muted'
                          }`}
                        >
                          <Footprints className="size-3" aria-hidden />
                          {path.is_accessible ? 'Step-free' : 'Has steps'}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleFlag(path, 'is_lit')}
                          title="Lit after dark"
                          className={`flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition ${
                            path.is_lit ? 'bg-saffron/15 text-saffron' : 'bg-muted/10 text-muted'
                          }`}
                        >
                          <Lightbulb className="size-3" aria-hidden />
                          {path.is_lit ? 'Lit' : 'Unlit'}
                        </button>

                        <button
                          type="button"
                          onClick={() => setPendingDelete(path)}
                          className="ml-auto rounded-lg p-1.5 text-muted transition hover:bg-clay/10 hover:text-clay"
                          aria-label="Delete this path"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    </li>
                  )
                })}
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
    </div>
  )
}
