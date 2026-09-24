import { useId } from 'react'
import { Check, DoorOpen, Loader2, MapPin, Plus, Trash2, X } from 'lucide-react'
import { INDOOR_PLACE_KINDS, type IndoorPlace, type IndoorPlaceKind } from '@/types/database'
import { floorName, kindName, placeLabel } from '@/lib/indoor-check'
import { CONNECTOR_KINDS, NAMELESS_KINDS, draftProblem, type PlaceDraft } from '@/lib/indoor-drafts'
import { BilingualField } from '@/components/form/BilingualField'
import { INPUT_CLASSES } from '@/components/form/Field'

/**
 * Rooms, doors, stairs and lifts on the floor on screen, and the form for
 * adding or changing one.
 */
export function PlacePanel({
  floor,
  places,
  selectedId,
  draft,
  saving,
  onSelect,
  onStartNew,
  onDraftChange,
  onSave,
  onCancel,
  onDelete,
}: {
  floor: number
  /** Everything on this floor, including stairs and lifts passing through it. */
  places: IndoorPlace[]
  selectedId: string | null
  draft: PlaceDraft | null
  saving: boolean
  onSelect: (place: IndoorPlace) => void
  onStartNew: () => void
  onDraftChange: (draft: PlaceDraft) => void
  onSave: () => void
  onCancel: () => void
  onDelete: (place: IndoorPlace) => void
}) {
  const kindId = useId()
  const topId = useId()
  const problem = draft ? draftProblem(draft, floor) : null
  const editing = draft?.id ? places.find((place) => place.id === draft.id) ?? null : null

  return (
    <section className="rounded-card bg-white shadow-soft">
      <header className="border-b border-line px-5 py-4">
        <h2 className="text-base">Rooms and doors</h2>
        <p className="mt-0.5 text-sm text-muted">
          Everything a visitor might walk to on this floor, and the entrances, stairs and lifts
          that get them there.
        </p>
      </header>

      {draft ? (
        <div className="space-y-4 px-5 py-4">
          <p className="text-sm font-medium">{draft.id ? 'Change this place' : 'Add a place'}</p>

          <div>
            <label htmlFor={kindId} className="block text-sm font-medium">
              What it is
            </label>
            <select
              id={kindId}
              value={draft.kind}
              onChange={(event) => {
                const kind = event.target.value as IndoorPlaceKind
                onDraftChange({ ...draft, kind, isAccessible: kind === 'stairs' ? false : draft.isAccessible })
              }}
              className={`${INPUT_CLASSES} mt-1.5`}
            >
              {INDOOR_PLACE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {kindName(kind)}
                </option>
              ))}
            </select>
          </div>

          <BilingualField
            label="Name"
            layout="stacked"
            hint={NAMELESS_KINDS.has(draft.kind) ? 'Optional for this kind.' : 'As it is signed: “Room 204”, “Registrar’s office”.'}
            english={draft.name}
            hindi={draft.nameHi}
            onEnglishChange={(name) => onDraftChange({ ...draft, name })}
            onHindiChange={(nameHi) => onDraftChange({ ...draft, nameHi })}
            maxLength={80}
            placeholder="Room 204"
            placeholderHindi="कक्ष 204"
          />

          {CONNECTOR_KINDS.has(draft.kind) && (
            <div>
              <label htmlFor={topId} className="block text-sm font-medium">
                Goes up to
              </label>
              <select
                id={topId}
                value={draft.topFloor}
                onChange={(event) => onDraftChange({ ...draft, topFloor: event.target.value })}
                className={`${INPUT_CLASSES} mt-1.5`}
              >
                <option value="">Choose the highest floor…</option>
                {Array.from({ length: 12 }, (_, index) => floor + 1 + index).map((top) => (
                  <option key={top} value={top}>
                    {floorName(top)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted">From the {floorName(floor).toLowerCase()} up to this floor.</p>
            </div>
          )}

          {draft.kind === 'stairs' ? (
            <p className="text-xs text-muted">Stairs are never step-free; add a lift or ramp for that.</p>
          ) : (
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={draft.isAccessible}
                onChange={(event) => onDraftChange({ ...draft, isAccessible: event.target.checked })}
                className="mt-0.5 size-4 accent-brand"
              />
              <span className="text-sm">
                <span className="block font-medium">Step-free</span>
                <span className="block text-xs text-muted">A wheelchair can get in without a step.</span>
              </span>
            </label>
          )}

          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(event) => onDraftChange({ ...draft, isActive: event.target.checked })}
              className="mt-0.5 size-4 accent-brand"
            />
            <span className="text-sm">
              <span className="block font-medium">Visible to visitors</span>
              <span className="block text-xs text-muted">Turn off to hide it while you check it.</span>
            </span>
          </label>

          <p className="flex items-center gap-1.5 text-xs text-muted">
            <MapPin className="size-3.5" aria-hidden />
            {draft.position ? 'Click the map again to move it.' : 'Click the map where it is.'}
          </p>

          {problem && draft.position && <p className="text-xs text-clay">{problem}</p>}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium transition hover:bg-paper disabled:opacity-50"
            >
              <X className="size-4" aria-hidden />
              {draft.id ? 'Close' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={problem !== null || saving}
              className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2 disabled:opacity-55"
            >
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
              Save
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => onDelete(editing)}
                disabled={saving}
                className="ml-auto flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium text-clay transition hover:bg-clay/8 disabled:opacity-50"
              >
                <Trash2 className="size-4" aria-hidden />
                Delete
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="px-5 py-4">
          <button
            type="button"
            onClick={onStartNew}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium transition hover:border-brand/30 hover:text-brand"
          >
            <Plus className="size-4" aria-hidden />
            Add a room or door
          </button>
        </div>
      )}

      {places.length > 0 && (
        <ul className="max-h-72 divide-y divide-line overflow-y-auto border-t border-line">
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => onSelect(place)}
                className={`flex w-full items-center gap-2.5 px-5 py-2.5 text-left transition hover:bg-paper ${
                  place.id === selectedId ? 'bg-brand/5' : ''
                }`}
              >
                <DoorOpen className={`size-4 shrink-0 ${place.is_active ? 'text-accent' : 'text-muted'}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{placeLabel(place)}</span>
                  <span className="block text-xs text-muted">
                    {kindName(place.kind)}
                    {place.top_floor !== null && CONNECTOR_KINDS.has(place.kind)
                      ? ` · ${floorName(place.floor).toLowerCase()} to ${floorName(place.top_floor).toLowerCase()}`
                      : ''}
                    {place.is_active ? '' : ' · hidden'}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
