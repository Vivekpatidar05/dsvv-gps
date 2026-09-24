import { useId } from 'react'
import { Check, Eye, EyeOff, ImageUp, Loader2, Move, Trash2, X } from 'lucide-react'
import { ACCEPTED_IMAGE_TYPES } from '@/lib/storage'
import { floorName } from '@/lib/indoor-check'
import type { FloorPlan } from '@/types/database'

const BUTTON =
  'flex items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium transition hover:border-brand/30 hover:text-brand disabled:opacity-50'

/**
 * The floor plan for the floor on screen: upload it, line it up on the
 * satellite view, and choose whether visitors see it.
 */
export function FloorPlanPanel({
  floor,
  plan,
  uploading,
  aligning,
  savingPlacement,
  opacity,
  onUpload,
  onStartAligning,
  onSavePlacement,
  onCancelAligning,
  onOpacity,
  onToggleVisible,
  onRemove,
}: {
  floor: number
  plan: FloorPlan | null
  uploading: boolean
  aligning: boolean
  savingPlacement: boolean
  opacity: number
  onUpload: (file: File) => void
  onStartAligning: () => void
  onSavePlacement: () => void
  onCancelAligning: () => void
  onOpacity: (value: number) => void
  onToggleVisible: () => void
  onRemove: () => void
}) {
  const inputId = useId()
  const opacityId = useId()
  const placed = plan?.corners != null

  return (
    <section className="rounded-card bg-white shadow-soft">
      <header className="border-b border-line px-5 py-4">
        <h2 className="text-base">{floorName(floor)} plan</h2>
        <p className="mt-0.5 text-sm text-muted">
          A drawing or photo of the floor plan, laid over the map so rooms can be placed on it —
          and shown to visitors walking the floor.
        </p>
      </header>

      <div className="space-y-4 px-5 py-4">
        {!plan ? (
          <p className="text-sm text-muted">
            No plan for this floor yet. A clear scan or photo taken straight on works best; rooms
            and corridors can also be placed without one, straight onto the satellite view.
          </p>
        ) : (
          <p className={`text-sm ${placed ? 'text-teal' : 'text-clay'}`}>
            {placed
              ? plan.is_active
                ? 'Placed on the map and shown to visitors.'
                : 'Placed on the map, hidden from visitors.'
              : 'Not placed on the map yet — visitors do not see it until it is.'}
          </p>
        )}

        {aligning ? (
          <div className="space-y-3 rounded-xl bg-accent-lt px-3.5 py-3 text-sm">
            <p>
              Drag the <span className="font-medium">round handle</span> to move the plan and the{' '}
              <span className="font-medium">square handle</span> to turn and resize it, until its
              walls sit on the roof. Lower the opacity to see the roof through it.
            </p>
            <div className="flex gap-2">
              <button type="button" className={BUTTON} onClick={onCancelAligning} disabled={savingPlacement}>
                <X className="size-4" aria-hidden />
                Cancel
              </button>
              <button
                type="button"
                onClick={onSavePlacement}
                disabled={savingPlacement}
                className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2 disabled:opacity-55"
              >
                {savingPlacement ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Check className="size-4" aria-hidden />
                )}
                Save placement
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <label htmlFor={inputId} className={`${BUTTON} cursor-pointer`} aria-disabled={uploading}>
              {uploading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <ImageUp className="size-4" aria-hidden />
              )}
              {uploading ? 'Uploading…' : plan ? 'Replace image' : 'Upload the plan'}
            </label>
            <input
              id={inputId}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(',')}
              className="sr-only"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) onUpload(file)
              }}
            />
            {plan && (
              <>
                <button type="button" className={BUTTON} onClick={onStartAligning}>
                  <Move className="size-4" aria-hidden />
                  {placed ? 'Adjust placement' : 'Place on the map'}
                </button>
                <button type="button" className={BUTTON} onClick={onToggleVisible} disabled={!placed}>
                  {plan.is_active ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  {plan.is_active ? 'Hide from visitors' : 'Show to visitors'}
                </button>
                <button
                  type="button"
                  className={`${BUTTON} hover:border-clay/30 hover:text-clay`}
                  onClick={onRemove}
                >
                  <Trash2 className="size-4" aria-hidden />
                  Remove
                </button>
              </>
            )}
          </div>
        )}

        {plan && (
          <div className="flex items-center gap-3">
            <label htmlFor={opacityId} className="text-xs font-medium text-muted">
              Opacity
            </label>
            <input
              id={opacityId}
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={opacity}
              onChange={(event) => onOpacity(Number(event.target.value))}
              className="w-40 accent-brand"
            />
          </div>
        )}
      </div>
    </section>
  )
}
