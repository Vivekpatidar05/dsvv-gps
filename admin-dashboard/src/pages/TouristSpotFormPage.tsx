import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2, Save, TriangleAlert } from 'lucide-react'
import {
  createTouristSpot,
  fetchTouristSpot,
  updateTouristSpot,
} from '@/lib/tourist-spots'
import { TOURIST_CATEGORY_META } from '@/lib/categories'
import { isValidSlug, slugify } from '@/lib/slug'
import { deleteByUrl, MEDIA_FOLDERS, uploadPanorama } from '@/lib/storage'
import { useToast } from '@/lib/toast-context'
import { createDraftTracker, DraftTrackerContext } from '@/lib/translation-drafts'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { TOURIST_CATEGORIES } from '@/types/database'
import type { TouristCategory, TouristSpotInsert } from '@/types/database'
import { Field, FormSection, INPUT_CLASSES } from '@/components/form/Field'
import { CategoryPicker } from '@/components/form/CategoryPicker'
import { DescriptionTabs, type DescriptionLang } from '@/components/form/DescriptionTabs'
import { PhotoUploader } from '@/components/form/PhotoUploader'
import { BilingualField } from '@/components/form/BilingualField'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

const MapPicker = lazy(() =>
  import('@/components/form/MapPicker').then((module) => ({ default: module.MapPicker })),
)

/** Every tourist spot takes the accent on the map, per the design system. */
const MARKER_COLOR = 'var(--color-accent)'

interface FormState {
  name: string
  name_hi: string
  slug: string
  category: TouristCategory
  short_desc: string
  short_desc_hi: string
  description: string
  description_hi: string
  spiritual_significance: string
  spiritual_significance_hi: string
  historical_period: string
  historical_period_hi: string
  best_visit_time: string
  best_visit_time_hi: string
  dress_code: string
  dress_code_hi: string
  photography_allowed: boolean
  latitude: number | null
  longitude: number | null
  photos: string[]
  cover_photo: string | null
  panorama_url: string | null
  is_active: boolean
}

const EMPTY_FORM: FormState = {
  name: '',
  name_hi: '',
  slug: '',
  category: 'temple',
  short_desc: '',
  short_desc_hi: '',
  description: '',
  description_hi: '',
  spiritual_significance: '',
  spiritual_significance_hi: '',
  historical_period: '',
  historical_period_hi: '',
  best_visit_time: '',
  best_visit_time_hi: '',
  dress_code: '',
  dress_code_hi: '',
  photography_allowed: true,
  latitude: null,
  longitude: null,
  photos: [],
  cover_photo: null,
  panorama_url: null,
  is_active: true,
}

type Errors = Partial<Record<keyof FormState, string>>

function orNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export default function TouristSpotFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { show } = useToast()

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
  const [uploadingPanorama, setUploadingPanorama] = useState(false)

  /** Generated up front so photos can upload before the row exists. */
  const recordIdRef = useRef(id ?? crypto.randomUUID())
  const recordId = recordIdRef.current
  const originalPhotosRef = useRef<string[]>([])
  const slugTouchedRef = useRef(isEdit)

  useEffect(() => {
    if (!id) return

    let cancelled = false
    setLoading(true)

    fetchTouristSpot(id)
      .then((spot) => {
        if (cancelled) return
        originalPhotosRef.current = spot.photos
        setForm({
          name: spot.name,
          name_hi: spot.name_hi ?? '',
          slug: spot.slug,
          category: spot.category,
          short_desc: spot.short_desc ?? '',
          short_desc_hi: spot.short_desc_hi ?? '',
          description: spot.description ?? '',
          description_hi: spot.description_hi ?? '',
          spiritual_significance: spot.spiritual_significance ?? '',
          spiritual_significance_hi: spot.spiritual_significance_hi ?? '',
          historical_period: spot.historical_period ?? '',
          historical_period_hi: spot.historical_period_hi ?? '',
          best_visit_time: spot.best_visit_time ?? '',
          best_visit_time_hi: spot.best_visit_time_hi ?? '',
          dress_code: spot.dress_code ?? '',
          dress_code_hi: spot.dress_code_hi ?? '',
          photography_allowed: spot.photography_allowed,
          latitude: spot.latitude,
          longitude: spot.longitude,
          photos: spot.photos,
          cover_photo: spot.cover_photo,
          panorama_url: spot.panorama_url,
          is_active: spot.is_active,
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

  function handleNameChange(name: string) {
    setForm((current) => ({
      ...current,
      name,
      slug: slugTouchedRef.current ? current.slug : slugify(name) || current.slug,
    }))
    setErrors((current) => ({ ...current, name: undefined, slug: undefined }))
  }

  function validate(): boolean {
    const next: Errors = {}

    if (!form.name.trim()) next.name = 'A name is required.'
    if (!form.slug.trim()) {
      next.slug = 'A web address is required.'
    } else if (!isValidSlug(form.slug)) {
      next.slug = 'Use lowercase letters, numbers and single hyphens, e.g. shantikunj-temple.'
    }
    if (form.latitude === null || form.longitude === null) {
      next.latitude = 'Click the map to place this spot’s pin.'
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handlePanorama(file: File | undefined) {
    if (!file) return
    setUploadingPanorama(true)
    try {
      const url = await uploadPanorama(file, MEDIA_FOLDERS.touristSpots, recordId)
      update('panorama_url', url)
      show('Panorama uploaded.')
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not upload the panorama.', 'error')
    } finally {
      setUploadingPanorama(false)
    }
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

    const payload: TouristSpotInsert = {
      id: recordId,
      slug: form.slug.trim(),
      name: form.name.trim(),
      name_hi: orNull(form.name_hi),
      category: form.category,
      short_desc: orNull(form.short_desc),
      short_desc_hi: orNull(form.short_desc_hi),
      description: orNull(form.description),
      description_hi: orNull(form.description_hi),
      spiritual_significance: orNull(form.spiritual_significance),
      spiritual_significance_hi: orNull(form.spiritual_significance_hi),
      historical_period: orNull(form.historical_period),
      historical_period_hi: orNull(form.historical_period_hi),
      best_visit_time: orNull(form.best_visit_time),
      best_visit_time_hi: orNull(form.best_visit_time_hi),
      dress_code: orNull(form.dress_code),
      dress_code_hi: orNull(form.dress_code_hi),
      photography_allowed: form.photography_allowed,
      latitude: form.latitude!,
      longitude: form.longitude!,
      photos: form.photos,
      cover_photo: form.cover_photo,
      panorama_url: form.panorama_url,
      is_active: form.is_active,
    }

    try {
      if (isEdit && id) {
        await updateTouristSpot(id, payload)
      } else {
        await createTouristSpot(payload)
      }

      const removed = originalPhotosRef.current.filter((url) => !form.photos.includes(url))
      if (removed.length > 0) {
        try {
          await deleteByUrl(...removed)
        } catch {
          // Unreferenced files waste a little quota; the save itself succeeded.
        }
      }

      show(`"${payload.name}" was saved.`)
      navigate('/tourist-spots')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not save this spot.'
      show(message, 'error')
      if (message.toLowerCase().includes('slug')) {
        setErrors((current) => ({ ...current, slug: message }))
      }
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <SkeletonGroup label="Loading tourist spot">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-6 h-64 rounded-card" />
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
            <p className="font-medium">Could not load this tourist spot</p>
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
          <h1 className="text-2xl">{isEdit ? 'Edit tourist spot' : 'Add tourist spot'}</h1>
          <p className="mt-1 text-sm text-muted">
            Shown in the mobile app’s Tourist Mode, with an audio guide and 360° view.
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
            onEnglishChange={handleNameChange}
            onHindiChange={(value) => update('name_hi', value)}
            placeholder="[SPOT NAME]"
          />

          <Field
            label="Web address (slug)"
            required
            hint="Used in the QR code link. Filled in from the name — change it only if you need to."
            error={errors.slug}
          >
            {(props) => (
              <div>
                <input
                  {...props}
                  type="text"
                  value={form.slug}
                  onChange={(event) => {
                    slugTouchedRef.current = true
                    update('slug', event.target.value)
                  }}
                  placeholder="spot-name"
                  className={`${INPUT_CLASSES} font-mono`}
                />
                {form.slug && isValidSlug(form.slug) && (
                  <p className="mt-1.5 font-mono text-xs text-muted">
                    dsvvgps://spot/{form.slug}
                  </p>
                )}
              </div>
            )}
          </Field>

          <Field label="Category" required>
            {() => (
              <CategoryPicker
                value={form.category}
                categories={TOURIST_CATEGORIES}
                meta={TOURIST_CATEGORY_META}
                onChange={(category) => update('category', category)}
              />
            )}
          </Field>

          <BilingualField
            label="Short description"
            hint="One line, shown on the map card."
            english={form.short_desc}
            hindi={form.short_desc_hi}
            onEnglishChange={(value) => update('short_desc', value)}
            onHindiChange={(value) => update('short_desc_hi', value)}
            maxLength={120}
            placeholder="[ONE-LINE SUMMARY]"
          />
        </FormSection>

        <FormSection
          title="Location"
          description="Click the map to drop the pin. Drag it to fine-tune, and switch to satellite to line it up precisely."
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
          title="Narration"
          description="Spoken by the audio guide. Preview it to hear how it will sound."
        >
          <DescriptionTabs
            values={{
              en: form.description,
              hi: form.description_hi,
            }}
            onChange={(key: DescriptionLang, value) => {
              const field =
                key === 'en' ? 'description' : 'description_hi'
              update(field, value)
            }}
          />
        </FormSection>

        <FormSection
          title="For visitors"
          description="Practical guidance a first-time visitor needs before arriving."
        >
          <BilingualField
            label="Spiritual significance"
            hint="Why this place matters — read aloud after the main description."
            rows={4}
            english={form.spiritual_significance}
            hindi={form.spiritual_significance_hi}
            onEnglishChange={(value) => update('spiritual_significance', value)}
            onHindiChange={(value) => update('spiritual_significance_hi', value)}
            placeholder="[SIGNIFICANCE]"
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <BilingualField
              label="Historical period"
              hint="Free text, e.g. “Founded 1971”."
              layout="stacked"
              english={form.historical_period}
              hindi={form.historical_period_hi}
              onEnglishChange={(value) => update('historical_period', value)}
              onHindiChange={(value) => update('historical_period_hi', value)}
              placeholder="[PERIOD]"
            />

            <BilingualField
              label="Best time to visit"
              hint="e.g. “Early morning aarti, 5–6 am”."
              layout="stacked"
              english={form.best_visit_time}
              hindi={form.best_visit_time_hi}
              onEnglishChange={(value) => update('best_visit_time', value)}
              onHindiChange={(value) => update('best_visit_time_hi', value)}
              placeholder="[BEST TIME]"
            />
          </div>

          <BilingualField
            label="Dress code"
            hint="Shown prominently before a visitor sets off, so nobody is turned away at the gate."
            english={form.dress_code}
            hindi={form.dress_code_hi}
            onEnglishChange={(value) => update('dress_code', value)}
            onHindiChange={(value) => update('dress_code_hi', value)}
            placeholder="[DRESS CODE]"
            placeholderHindi="कुर्ता पजामा"
          />

          <Toggle
            label="Photography allowed"
            description="Turn this off for places where cameras are not permitted. Visitors see a clear warning on the detail screen."
            checked={form.photography_allowed}
            onChange={(checked) => update('photography_allowed', checked)}
          />
        </FormSection>

        <FormSection
          title="Photos"
          description="The cover photo appears on the map card; the rest form the gallery."
        >
          <PhotoUploader
            photos={form.photos}
            coverPhoto={form.cover_photo}
            folder={MEDIA_FOLDERS.touristSpots}
            recordId={recordId}
            onPhotosChange={(photos) => update('photos', photos)}
            onCoverChange={(cover) => update('cover_photo', cover)}
            title={form.name}
            category={form.category}
          />

          <Field
            label="360° panorama"
            hint="A single equirectangular image, used for the virtual tour."
          >
            {(props) => (
              <div className="flex flex-wrap items-center gap-3">
                <input
                  {...props}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingPanorama}
                  onChange={(event) => void handlePanorama(event.target.files?.[0])}
                  className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-paper file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-line"
                />
                {uploadingPanorama && (
                  <span className="flex items-center gap-2 text-sm text-muted">
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Uploading…
                  </span>
                )}
                {form.panorama_url && !uploadingPanorama && (
                  <button
                    type="button"
                    onClick={() => update('panorama_url', null)}
                    className="text-sm font-medium text-clay underline-offset-2 hover:underline"
                  >
                    Remove panorama
                  </button>
                )}
              </div>
            )}
          </Field>
        </FormSection>

        <FormSection title="Visibility">
          <Toggle
            label="Visible to visitors"
            description="Turn this off to hide the spot from the mobile app while you finish its details."
            checked={form.is_active}
            onChange={(checked) => update('is_active', checked)}
          />
        </FormSection>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          to="/tourist-spots"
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
      to="/tourist-spots"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand"
    >
      <ArrowLeft className="size-4" aria-hidden />
      All tourist spots
    </Link>
  )
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-brand"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{description}</span>
      </span>
    </label>
  )
}
