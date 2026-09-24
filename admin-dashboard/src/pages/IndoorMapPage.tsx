import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, TriangleAlert } from 'lucide-react'
import { fetchBuilding } from '@/lib/buildings'
import {
  asVisitorsSee,
  createCorridor,
  createPlace,
  deleteCorridor,
  deleteFloorPlan,
  deletePlace,
  fetchIndoorData,
  saveFloorPlanImage,
  updateCorridor,
  updateFloorPlan,
  updatePlace,
  type IndoorData,
} from '@/lib/indoor-maps'
import { checkIndoorMap, floorName, placeLabel, type IndoorIssue } from '@/lib/indoor-check'
import {
  CONNECTOR_KINDS,
  draftFrom,
  draftProblem,
  draftToRow,
  emptyDraft,
  type PlaceDraft,
} from '@/lib/indoor-drafts'
import {
  cornersOf,
  placementFromCorners,
  startingPlacement,
  type Corners,
  type Placement,
} from '@/lib/plan-placement'
import { parseOutline } from '@/lib/outline'
import { deleteByUrl, uploadFloorPlan } from '@/lib/storage'
import { missingMapEnv } from '@/lib/env'
import { useToast } from '@/lib/toast-context'
import { useCampusIntelligence } from '@/hooks/useCampusIntelligence'
import type { LngLat } from '@/lib/geo'
import type { Building, IndoorPath, IndoorPlace, PathPoints } from '@/types/database'
import { MigrationNotice } from '@/components/MigrationNotice'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { FloorPlanPanel } from '@/components/indoor/FloorPlanPanel'
import { CorridorPanel } from '@/components/indoor/CorridorPanel'
import { PlacePanel } from '@/components/indoor/PlacePanel'
import { IndoorCheckPanel } from '@/components/indoor/IndoorCheckPanel'
import type { EditorMode } from '@/components/indoor/IndoorEditorMap'

/** Mapbox GL is large; the map arrives while the panels are already usable. */
const IndoorEditorMap = lazy(() =>
  import('@/components/indoor/IndoorEditorMap').then((module) => ({ default: module.IndoorEditorMap })),
)

const LOWEST_FLOOR = -5
const HIGHEST_FLOOR = 100

/** The natural proportions of an image, height ÷ width. */
function imageAspect(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () =>
      image.naturalWidth > 0 ? resolve(image.naturalHeight / image.naturalWidth) : reject(new Error('empty image'))
    image.onerror = () => reject(new Error('Could not load the floor plan image.'))
    image.src = url
  })
}

/**
 * The inside of one building, floor by floor: its floor plans pinned to the
 * map, the corridors, and the rooms, doors, stairs and lifts — what the app
 * uses to guide a visitor from the campus path to a room door.
 */
export default function IndoorMapPage() {
  const { id = '' } = useParams<{ id: string }>()
  const { show } = useToast()
  const campus = useCampusIntelligence()

  const [building, setBuilding] = useState<Building | null>(null)
  const [data, setData] = useState<IndoorData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [floor, setFloor] = useState(0)
  const [addedFloors, setAddedFloors] = useState<number[]>([])
  const [mode, setMode] = useState<EditorMode>('idle')
  const [corridorDraft, setCorridorDraft] = useState<PathPoints>([])
  const [placeDraft, setPlaceDraft] = useState<PlaceDraft | null>(null)
  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(null)
  const [aligning, setAligning] = useState(false)
  const [placementDraft, setPlacementDraft] = useState<Placement | null>(null)
  const [opacity, setOpacity] = useState(0.75)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [focus, setFocus] = useState<{ key: string; points: LngLat[] } | null>(null)
  const [removingPlan, setRemovingPlan] = useState(false)
  const [pendingPlaceDelete, setPendingPlaceDelete] = useState<IndoorPlace | null>(null)
  const [pendingCorridorDelete, setPendingCorridorDelete] = useState<IndoorPath | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [buildingRow, indoor] = await Promise.all([fetchBuilding(id), fetchIndoorData(id)])
      setBuilding(buildingRow)
      setData(indoor)
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load this building.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (campus === 'ready') void load()
    if (campus === 'missing' || campus === 'error') setLoading(false)
  }, [campus, load])

  const outline = useMemo(() => (building ? parseOutline(building.outline) : null), [building])
  const pin: LngLat | null = building ? [building.longitude, building.latitude] : null

  const floors = useMemo(() => {
    const all = new Set<number>([0, floor, ...addedFloors])
    for (const plan of data?.plans ?? []) all.add(plan.floor)
    for (const corridor of data?.corridors ?? []) all.add(corridor.floor)
    for (const place of data?.places ?? []) {
      all.add(place.floor)
      if (CONNECTOR_KINDS.has(place.kind) && place.top_floor !== null) {
        for (let level = place.floor; level <= place.top_floor; level += 1) all.add(level)
      }
    }
    return [...all].sort((a, b) => a - b)
  }, [data, addedFloors, floor])

  const plan = data?.plans.find((row) => row.floor === floor) ?? null
  const corridors = useMemo(
    () => (data?.corridors ?? []).filter((corridor) => corridor.floor === floor),
    [data, floor],
  )
  const places = useMemo(
    () =>
      (data?.places ?? []).filter(
        (place) =>
          place.floor === floor ||
          (CONNECTOR_KINDS.has(place.kind) &&
            place.top_floor !== null &&
            place.floor <= floor &&
            floor <= place.top_floor),
      ),
    [data, floor],
  )

  const report = useMemo(() => (data ? checkIndoorMap(asVisitorsSee(data, id)) : null), [data, id])

  const mapPlan = useMemo(() => {
    if (!plan) return null
    if (aligning && placementDraft) return { url: plan.image_url, placement: placementDraft }
    if (plan.corners && plan.corners.length === 4) {
      return { url: plan.image_url, placement: placementFromCorners(plan.corners as Corners) }
    }
    return null
  }, [plan, aligning, placementDraft])

  const mapCorridors = useMemo(
    () => corridors.map((corridor) => ({ id: corridor.id, points: corridor.points, accessible: corridor.is_accessible })),
    [corridors],
  )
  const mapPlaces = useMemo(
    () =>
      places.map((place) => ({
        id: place.id,
        kind: place.kind,
        label: place.name ?? '',
        lngLat: [place.longitude, place.latitude] as LngLat,
        hidden: !place.is_active,
      })),
    [places],
  )

  /** The floor a draft belongs to: its own for a saved place, else the one on screen. */
  const draftFloor = placeDraft?.id
    ? (data?.places.find((place) => place.id === placeDraft.id)?.floor ?? floor)
    : floor

  function replaceData(update: (current: IndoorData) => IndoorData) {
    setData((current) => (current ? update(current) : current))
  }

  function stopEverything() {
    setMode('idle')
    setCorridorDraft([])
    setPlaceDraft(null)
    setSelectedCorridorId(null)
    setAligning(false)
    setPlacementDraft(null)
  }

  function goToFloor(next: number) {
    stopEverything()
    setFloor(next)
  }

  function addFloor(direction: 1 | -1) {
    const next = direction === 1 ? Math.max(...floors) + 1 : Math.min(...floors) - 1
    if (next < LOWEST_FLOOR || next > HIGHEST_FLOOR) return
    setAddedFloors((current) => [...current, next])
    goToFloor(next)
  }

  // ------------------------------------------------------------------ plan

  async function handleUpload(file: File) {
    if (!building || !pin) return
    setUploading(true)
    let uploadedUrl: string | null = null
    try {
      const { url, aspect } = await uploadFloorPlan(file, building.id)
      uploadedUrl = url
      const previous = plan
      const saved = await saveFloorPlanImage(building.id, floor, url, previous)
      uploadedUrl = null
      replaceData((current) => ({
        ...current,
        plans: previous
          ? current.plans.map((row) => (row.id === saved.id ? saved : row))
          : [...current.plans, saved].sort((a, b) => a.floor - b.floor),
      }))
      // Straight on to placing it: where the old plan was if there was one,
      // otherwise over the building.
      const start =
        previous?.corners && previous.corners.length === 4
          ? { ...placementFromCorners(previous.corners as Corners), aspect }
          : startingPlacement(pin, aspect, outline)
      setMode('idle')
      setPlaceDraft(null)
      setCorridorDraft([])
      setPlacementDraft(start)
      setAligning(true)
      setFocus({ key: `plan:${saved.id}:${Date.now()}`, points: cornersOf(start) })
      show('Plan uploaded. Now line it up with the roof and save its placement.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not upload the plan.', 'error')
      if (uploadedUrl) {
        // Uploaded but never saved against a floor: nothing points at it.
        void deleteByUrl(uploadedUrl).catch(() => {})
      }
    } finally {
      setUploading(false)
    }
  }

  async function startAligning() {
    if (!plan || !pin) return
    try {
      const start =
        plan.corners && plan.corners.length === 4
          ? placementFromCorners(plan.corners as Corners)
          : startingPlacement(pin, await imageAspect(plan.image_url), outline)
      setMode('idle')
      setPlaceDraft(null)
      setCorridorDraft([])
      setPlacementDraft(start)
      setAligning(true)
      setFocus({ key: `plan:${plan.id}:${Date.now()}`, points: cornersOf(start) })
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not load the plan.', 'error')
    }
  }

  async function savePlacement() {
    if (!plan || !placementDraft) return
    setSaving(true)
    try {
      const saved = await updateFloorPlan(plan.id, { corners: cornersOf(placementDraft) })
      replaceData((current) => ({ ...current, plans: current.plans.map((row) => (row.id === saved.id ? saved : row)) }))
      setAligning(false)
      setPlacementDraft(null)
      show(saved.is_active ? 'Placement saved — visitors now see this plan.' : 'Placement saved.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not save the placement.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function togglePlanVisible() {
    if (!plan) return
    try {
      const saved = await updateFloorPlan(plan.id, { is_active: !plan.is_active })
      replaceData((current) => ({ ...current, plans: current.plans.map((row) => (row.id === saved.id ? saved : row)) }))
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not change that.', 'error')
    }
  }

  async function removePlan() {
    if (!plan) return
    setSaving(true)
    try {
      await deleteFloorPlan(plan)
      replaceData((current) => ({ ...current, plans: current.plans.filter((row) => row.id !== plan.id) }))
      setAligning(false)
      setPlacementDraft(null)
      setRemovingPlan(false)
      show('Floor plan removed.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not remove the plan.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // ------------------------------------------------------------- corridors

  async function saveCorridor() {
    if (corridorDraft.length < 2) return
    setSaving(true)
    try {
      const saved = await createCorridor(id, floor, corridorDraft)
      replaceData((current) => ({ ...current, corridors: [...current.corridors, saved] }))
      setCorridorDraft([])
      setMode('idle')
      show('Corridor saved.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not save the corridor.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggleCorridor(corridor: IndoorPath) {
    try {
      const saved = await updateCorridor(corridor.id, { is_accessible: !corridor.is_accessible })
      replaceData((current) => ({
        ...current,
        corridors: current.corridors.map((row) => (row.id === saved.id ? saved : row)),
      }))
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not change that.', 'error')
    }
  }

  async function removeCorridor() {
    const corridor = pendingCorridorDelete
    if (!corridor) return
    setSaving(true)
    try {
      await deleteCorridor(corridor.id)
      replaceData((current) => ({ ...current, corridors: current.corridors.filter((row) => row.id !== corridor.id) }))
      if (selectedCorridorId === corridor.id) setSelectedCorridorId(null)
      setPendingCorridorDelete(null)
      show('Corridor deleted.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not delete the corridor.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // ---------------------------------------------------------------- places

  function editPlace(place: IndoorPlace) {
    setAligning(false)
    setPlacementDraft(null)
    setCorridorDraft([])
    setSelectedCorridorId(null)
    setPlaceDraft(draftFrom(place))
    setMode('place')
    setFocus({ key: `place:${place.id}:${Date.now()}`, points: [[place.longitude, place.latitude]] })
  }

  async function savePlace() {
    if (!placeDraft || draftProblem(placeDraft, draftFloor) !== null) return
    setSaving(true)
    try {
      const row = draftToRow(placeDraft, id, draftFloor)
      const saved = placeDraft.id ? await updatePlace(placeDraft.id, row) : await createPlace(row)
      replaceData((current) => ({
        ...current,
        places: placeDraft.id
          ? current.places.map((place) => (place.id === saved.id ? saved : place))
          : [...current.places, saved],
      }))
      setPlaceDraft(null)
      setMode('idle')
      show(`${placeLabel(saved)} saved.`)
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not save it.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function removePlace() {
    const place = pendingPlaceDelete
    if (!place) return
    setSaving(true)
    try {
      await deletePlace(place.id)
      replaceData((current) => ({ ...current, places: current.places.filter((row) => row.id !== place.id) }))
      setPlaceDraft(null)
      setMode('idle')
      setPendingPlaceDelete(null)
      show(`${placeLabel(place)} deleted.`)
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not delete it.', 'error')
    } finally {
      setSaving(false)
    }
  }

  function showIssue(issue: IndoorIssue) {
    const place = issue.placeId ? data?.places.find((row) => row.id === issue.placeId) : undefined
    if (issue.floor !== undefined && issue.floor !== floor) goToFloor(issue.floor)
    if (place) editPlace(place)
  }

  function handleMapClick(lngLat: LngLat) {
    if (mode === 'corridor') setCorridorDraft((current) => [...current, lngLat])
    else if (mode === 'place') setPlaceDraft((current) => (current ? { ...current, position: lngLat } : current))
  }

  // ------------------------------------------------------------------ view

  const backLink = (
    <Link
      to={id ? `/buildings/${id}/edit` : '/buildings'}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {building ? building.name : 'Back to the building'}
    </Link>
  )

  if (campus === 'missing') {
    return (
      <div>
        {backLink}
        <h1 className="mt-3 text-2xl">Indoor map</h1>
        <div className="mt-6">
          <MigrationNotice feature="indoor maps" />
        </div>
      </div>
    )
  }

  if (loading || campus === 'checking') {
    return (
      <SkeletonGroup label="Loading indoor map">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-6 h-[560px] rounded-card" />
      </SkeletonGroup>
    )
  }

  if (error || campus === 'error' || !building || !data || !pin) {
    return (
      <div>
        {backLink}
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load the indoor map</p>
            <p className="mt-0.5 text-clay/85">{error ?? 'Please reload the page and try again.'}</p>
          </div>
        </div>
      </div>
    )
  }

  const mapMessage =
    missingMapEnv.length > 0
      ? 'Add VITE_MAPBOX_TOKEN to admin-dashboard/.env to draw indoor maps.'
      : null

  return (
    <div>
      {backLink}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Indoor map</h1>
          <p className="mt-1 text-sm text-muted">
            Floor plans, corridors and rooms inside {building.name}. The app uses them to guide a
            visitor from the door to the room.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Floors">
        {floors.map((level) => (
          <button
            key={level}
            type="button"
            role="tab"
            aria-selected={level === floor}
            onClick={() => goToFloor(level)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              level === floor ? 'bg-brand text-white shadow-soft' : 'bg-white text-ink hover:bg-paper'
            }`}
          >
            {floorName(level)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => addFloor(1)}
          className="flex items-center gap-1 rounded-full border border-dashed border-line px-3 py-1.5 text-xs font-medium text-muted transition hover:border-brand/40 hover:text-brand"
        >
          <Plus className="size-3.5" aria-hidden />
          Floor above
        </button>
        <button
          type="button"
          onClick={() => addFloor(-1)}
          className="flex items-center gap-1 rounded-full border border-dashed border-line px-3 py-1.5 text-xs font-medium text-muted transition hover:border-brand/40 hover:text-brand"
        >
          <Plus className="size-3.5" aria-hidden />
          Basement
        </button>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="overflow-hidden rounded-card bg-white shadow-soft">
            <div className="h-[640px] w-full">
              {mapMessage ? (
                <p className="p-5 text-sm text-muted">{mapMessage}</p>
              ) : (
                <Suspense
                  fallback={
                    <SkeletonGroup label="Loading map">
                      <Skeleton className="h-[640px] rounded-none" />
                    </SkeletonGroup>
                  }
                >
                  <IndoorEditorMap
                    centre={pin}
                    outline={outline}
                    plan={mapPlan}
                    planOpacity={opacity}
                    aligning={aligning}
                    onPlacementChange={setPlacementDraft}
                    corridors={mapCorridors}
                    selectedCorridorId={selectedCorridorId}
                    onSelectCorridor={(corridorId) => {
                      setSelectedCorridorId(corridorId)
                      setPlaceDraft(null)
                      setMode('idle')
                    }}
                    places={mapPlaces}
                    selectedPlaceId={placeDraft?.id ?? null}
                    onSelectPlace={(placeId) => {
                      const place = data.places.find((row) => row.id === placeId)
                      if (place) editPlace(place)
                    }}
                    mode={mode}
                    draft={corridorDraft}
                    pending={placeDraft?.position ?? null}
                    onMapClick={handleMapClick}
                    focus={focus}
                  />
                </Suspense>
              )}
            </div>
          </div>
          <p className="mt-2 px-1 text-xs text-muted">
            {mode === 'corridor'
              ? 'Click along the corridor on this floor.'
              : mode === 'place'
                ? 'Click the map where it is.'
                : 'Click a room or corridor to change it. Dashed white is the building’s outline.'}
          </p>
        </div>

        <div className="space-y-6">
          {report && <IndoorCheckPanel report={report} onShow={showIssue} />}

          <FloorPlanPanel
            floor={floor}
            plan={plan}
            uploading={uploading}
            aligning={aligning}
            savingPlacement={saving}
            opacity={opacity}
            onUpload={(file) => void handleUpload(file)}
            onStartAligning={() => void startAligning()}
            onSavePlacement={() => void savePlacement()}
            onCancelAligning={() => {
              setAligning(false)
              setPlacementDraft(null)
            }}
            onOpacity={setOpacity}
            onToggleVisible={() => void togglePlanVisible()}
            onRemove={() => setRemovingPlan(true)}
          />

          <CorridorPanel
            corridors={corridors}
            selectedId={selectedCorridorId}
            drawing={mode === 'corridor'}
            draftPoints={corridorDraft.length}
            saving={saving}
            onSelect={(corridor) => {
              setSelectedCorridorId(corridor.id)
              setFocus({ key: `corridor:${corridor.id}:${Date.now()}`, points: corridor.points })
            }}
            onStartDrawing={() => {
              setAligning(false)
              setPlacementDraft(null)
              setPlaceDraft(null)
              setCorridorDraft([])
              setMode('corridor')
            }}
            onUndo={() => setCorridorDraft((current) => current.slice(0, -1))}
            onCancel={() => {
              setCorridorDraft([])
              setMode('idle')
            }}
            onSave={() => void saveCorridor()}
            onToggleStepFree={(corridor) => void toggleCorridor(corridor)}
            onDelete={setPendingCorridorDelete}
          />

          <PlacePanel
            floor={draftFloor}
            places={places}
            selectedId={placeDraft?.id ?? null}
            draft={placeDraft}
            saving={saving}
            onSelect={editPlace}
            onStartNew={() => {
              setAligning(false)
              setPlacementDraft(null)
              setCorridorDraft([])
              setPlaceDraft(emptyDraft())
              setMode('place')
            }}
            onDraftChange={setPlaceDraft}
            onSave={() => void savePlace()}
            onCancel={() => {
              setPlaceDraft(null)
              setMode('idle')
            }}
            onDelete={setPendingPlaceDelete}
          />
        </div>
      </div>

      <ConfirmDialog
        open={removingPlan}
        busy={saving}
        title="Remove this floor plan?"
        description="The image is deleted and visitors no longer see it. Corridors and rooms on this floor stay."
        confirmLabel="Remove plan"
        onConfirm={() => void removePlan()}
        onCancel={() => !saving && setRemovingPlan(false)}
      />
      <ConfirmDialog
        open={pendingPlaceDelete !== null}
        busy={saving}
        title={`Delete ${pendingPlaceDelete ? placeLabel(pendingPlaceDelete) : 'this place'}?`}
        description="Visitors can no longer be guided to it. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => void removePlace()}
        onCancel={() => !saving && setPendingPlaceDelete(null)}
      />
      <ConfirmDialog
        open={pendingCorridorDelete !== null}
        busy={saving}
        title="Delete this corridor?"
        description="Rooms joined to it are rejoined to the nearest corridor left, if any is close enough."
        confirmLabel="Delete corridor"
        onConfirm={() => void removeCorridor()}
        onCancel={() => !saving && setPendingCorridorDelete(null)}
      />
    </div>
  )
}
