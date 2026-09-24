import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2, Save, TriangleAlert } from 'lucide-react'
import {
  createPhotoSpot,
  fetchPhotoSpot,
  updatePhotoSpot,
  updatePhotoSpotFacing,
} from '@/lib/photo-spots'
import { useCampusIntelligence } from '@/hooks/useCampusIntelligence'
import { deleteByUrl, MEDIA_FOLDERS } from '@/lib/storage'
import { useToast } from '@/lib/toast-context'
import { createDraftTracker, DraftTrackerContext } from '@/lib/translation-drafts'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import type { PhotoSpotInsert } from '@/types/database'
import { FormSection } from '@/components/form/Field'
import { PhotoUploader } from '@/components/form/PhotoUploader'
import { BilingualField } from '@/components/form/BilingualField'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { FacingPicker } from '@/components/form/FacingPicker'
import { MigrationNotice } from '@/components/MigrationNotice'

const MapPicker = lazy(() =>
  import('@/components/form/MapPicker').then((module) => ({ default: module.MapPicker })),
)

/**
 * Photo spots have no category, so no category colour. Indigo is the one brand
 * colour not already spoken for by a marker type — my choice, not the spec's,
 * which assigns no colour to this feature.
 */
const MARKER_COLOR = 'var(--color-brand)'

/**
 * Suggestions, not a fixed list — the column is free text, and staff will have
 * phrasing of their own. Offered so the common answers stay consistent rather
 * than becoming "golden hour", "Golden Hour" and "goldenhour".
 */
const BEST_TIME_SUGGESTIONS = [
  'Sunrise',
  'Early morning',
  'Golden hour',
  'Late afternoon',
  'Sunset',
  'Blue hour',
  'Night',
  'Monsoon season',
]

interface FormState {
  name: string
  name_hi: string
  description: string
  description_hi: string
  best_time: string
  best_time_hi: string
  latitude: number | null
  longitude: number | null
  sample_photos: string[]
  is_active: boolean
  /** Migration 0007: compass degrees as typed, '' when not set. */
  facing: string
}

const EMPTY_FORM: FormState = {
  name: '',
  name_hi: '',
  description: '',
  description_hi: '',
  best_time: '',
  best_time_hi: '',
  latitude: null,
  longitude: null,
  sample_photos: [],
  is_active: true,
  facing: '',
}

type Errors = Partial<Record<keyof FormState, string>>

function orNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export default function PhotoSpotFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { show } = useToast()
  const campus = useCampusIntelligence()

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  /** Hindi boxes still holding a machine draft nobody has read — asked about before saving. */
  const [draftTracker] = useState(createDraftTracker)
  const [unreadDrafts, setUnreadDrafts] = useState<string[] | null>(null)
  const draftsAcceptedRef = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [loading, setLoading] = useState(isEdit)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  /** Generated up front so photos can upload before the row exists. */
  const recordIdRef = useRef(id ?? crypto.randomUUID())
  const recordId = recordIdRef.current
  const originalPhotosRef = useRef<string[]>([])
  /** The direction as loaded, so it is only written when changed. */
  const originalFacingRef = useRef('')

  useEffect(() => {
    if (!id) return

    let cancelled = false
    setLoading(true)

    fetchPhotoSpot(id)
      .then((spot) => {
        if (cancelled) return
        originalPhotosRef.current = spot.sample_photos
        const facing = typeof spot.facing_degrees === 'number' ? String(spot.facing_degrees) : ''
        originalFacingRef.current = facing
        setForm({
          name: spot.name,
          name_hi: spot.name_hi ?? '',
          description: spot.description ?? '',
          description_hi: spot.description_hi ?? '',
          best_time: spot.best_time ?? '',
          best_time_hi: spot.best_time_hi ?? '',
          latitude: spot.latitude,
          longitude: spot.longitude,
          sample_photos: spot.sample_photos,
          is_active: spot.is_active,
          facing,
        })
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setLoadError(caught instanceof Error ? caught.message : 'Could not load this spot.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [id])

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  function validate(): boolean {
    const next: Errors = {}

    if (!form.name.trim()) next.name = 'A name is required.'
    if (form.latitude === null || form.longitude === null) {
      next.latitude = 'Click the map to place this spot’s pin.'
    }
    if (form.facing.trim() !== '') {
      const facing = Number(form.facing)
      if (!Number.isFinite(facing) || facing < 0 || facing >= 360) {
        next.facing = 'Use a bearing from 0 (north) to 359, or leave it empty.'
      }
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    if (!validate()) {
      show('Please fix the highlighted fields.', 'error')
      return
    }

    const unread = draftTracker.unread()
    if (unread.length > 0 && !draftsAcceptedRef.current) {
      setUnreadDrafts(unread)
      return
    }
    draftsAcceptedRef.current = false

    setSaving(true)

    const payload: PhotoSpotInsert = {
      id: recordId,
      name: form.name.trim(),
      name_hi: orNull(form.name_hi),
      description: orNull(form.description),
      description_hi: orNull(form.description_hi),
      best_time: orNull(form.best_time),
      best_time_hi: orNull(form.best_time_hi),
      latitude: form.latitude!,
      longitude: form.longitude!,
      sample_photos: form.sample_photos,
      is_active: form.is_active,
    }

    try {
      if (isEdit && id) {
        await updatePhotoSpot(id, payload)
      } else {
        await createPhotoSpot(payload)
      }

      const removed = originalPhotosRef.current.filter(
        (url) => !form.sample_photos.includes(url),
      )
      if (removed.length > 0) {
        try {
          await deleteByUrl(...removed)
        } catch {
          // Unreferenced files waste a little quota; the save itself succeeded.
        }
      }

      const facingChanged = form.facing.trim() !== originalFacingRef.current
      if (campus === 'ready' && facingChanged) {
        try {
          await updatePhotoSpotFacing(
            recordId,
            form.facing.trim() === '' ? null : Math.round(Number(form.facing)) % 360,
          )
        } catch (caught) {
          show(
            `"${payload.name}" was saved, but not its direction: ${
              caught instanceof Error ? caught.message : 'please try again.'
            }`,
            'error',
          )
          navigate('/photo-spots')
          return
        }
      }

      show(`"${payload.name}" was saved.`)
      navigate('/photo-spots')
    } catch (caught) {
      show(
        caught instanceof Error ? caught.message : 'Could not save this photo spot.',
        'error',
      )
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <SkeletonGroup label="Loading photo spot">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-6 h-56 rounded-card" />
        <Skeleton className="mt-6 h-96 rounded-card" />
      </SkeletonGroup>
    )
  }

  if (loadError) {
    return (
      <div>
        <BackLink />
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load this photo spot</p>
            <p className="mt-0.5 text-clay/85">{loadError}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <DraftTrackerContext.Provider value={draftTracker}>
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      <BackLink />

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">{isEdit ? 'Edit photo spot' : 'Add photo spot'}</h1>
          <p className="mt-1 text-sm text-muted">
            A place worth photographing, shown as its own layer on the campus map.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2 disabled:opacity-55"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Save className="size-4" aria-hidden />
          )}
          {saving ? 'Saving…' : 'Save spot'}
        </button>
      </div>

      <div className="mt-6 space-y-6">
        <FormSection title="Basics">
          <BilingualField
            label="Name"
            required
            error={errors.name}
            english={form.name}
            hindi={form.name_hi}
            onEnglishChange={(value) => update('name', value)}
            onHindiChange={(value) => update('name_hi', value)}
            placeholder="[SPOT NAME]"
          />

          <BilingualField
            label="Best time"
            hint="When the light is right. Pick a suggestion or write your own."
            listId="best-time-suggestions"
            english={form.best_time}
            hindi={form.best_time_hi}
            onEnglishChange={(value) => update('best_time', value)}
            onHindiChange={(value) => update('best_time_hi', value)}
            placeholder="Golden hour"
            placeholderHindi="सुनहरा प्रकाश"
          />
          <datalist id="best-time-suggestions">
            {BEST_TIME_SUGGESTIONS.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>

          <BilingualField
            label="Description"
            hint="What makes this spot worth the walk — which direction to face, what is in frame."
            rows={4}
            english={form.description}
            hindi={form.description_hi}
            onEnglishChange={(value) => update('description', value)}
            onHindiChange={(value) => update('description_hi', value)}
            placeholder="[WHAT MAKES THIS SPOT GOOD]"
          />
        </FormSection>

        <FormSection
          title="Location"
          description="Click the map to drop the pin — this is where the photographer should stand, not what they are pointing at."
        >
          <Suspense
            fallback={
              <SkeletonGroup label="Loading map">
                <Skeleton className="h-80 rounded-card sm:h-96" />
              </SkeletonGroup>
            }
          >
            <MapPicker
              latitude={form.latitude}
              longitude={form.longitude}
              markerColor={MARKER_COLOR}
              onChange={(latitude, longitude) => {
                setForm((current) => ({ ...current, latitude, longitude }))
                setErrors((current) => ({ ...current, latitude: undefined }))
              }}
            />
          </Suspense>
          {errors.latitude && (
            <p role="alert" className="text-xs text-clay">
              {errors.latitude}
            </p>
          )}
        </FormSection>

        <FormSection
          title="Which way to point the camera"
          description="With a direction, the app tells visitors when the sun is behind them and the view is lit — and when it is in their eyes. Optional."
        >
          {campus === 'missing' && <MigrationNotice feature="photo directions and best light" compact />}
          {campus === 'ready' && (
            <FacingPicker
              value={form.facing}
              onChange={(value) => update('facing', value)}
              latitude={form.latitude}
              longitude={form.longitude}
              error={errors.facing}
            />
          )}
          {campus === 'checking' && (
            <SkeletonGroup label="Loading">
              <Skeleton className="h-36 rounded-card" />
            </SkeletonGroup>
          )}
        </FormSection>

        <FormSection
          title="Sample photos"
          description="Examples of what a visitor can expect. The first one is used as the card image."
        >
          <PhotoUploader
            photos={form.sample_photos}
            folder={MEDIA_FOLDERS.photoSpots}
            recordId={recordId}
            onPhotosChange={(photos) => update('sample_photos', photos)}
          />
        </FormSection>

        <FormSection title="Visibility">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => update('is_active', event.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-brand"
            />
            <span>
              <span className="block text-sm font-medium">Visible to visitors</span>
              <span className="block text-xs text-muted">
                Turn this off to hide the spot from the mobile app while you finish its details.
              </span>
            </span>
          </label>
        </FormSection>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          to="/photo-spots"
          className="rounded-xl border border-line bg-white px-4 py-2.5 text-center text-sm font-medium transition hover:bg-paper"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saving}
          className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2 disabled:opacity-55"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Save className="size-4" aria-hidden />
          )}
          {saving ? 'Saving…' : 'Save spot'}
        </button>
      </div>
      <ConfirmDialog
        open={unreadDrafts !== null}
        tone="primary"
        title="Save Hindi nobody has read?"
        description={`${[...new Set(unreadDrafts ?? [])].join(', ')} still ${
          (unreadDrafts?.length ?? 0) === 1 ? 'holds' : 'hold'
        } a machine translation, word for word. Machine translation gets names and meanings wrong — read it through first, or save it as it is.`}
        confirmLabel="Save as it is"
        onConfirm={() => {
          draftsAcceptedRef.current = true
          setUnreadDrafts(null)
          formRef.current?.requestSubmit()
        }}
        onCancel={() => setUnreadDrafts(null)}
      />
    </form>
    </DraftTrackerContext.Provider>
  )
}

function BackLink() {
  return (
    <Link
      to="/photo-spots"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand"
    >
      <ArrowLeft className="size-4" aria-hidden />
      All photo spots
    </Link>
  )
}
