import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2, Save, TriangleAlert } from 'lucide-react'
import {
  createBuilding,
  fetchBuilding,
  updateBuilding,
} from '@/lib/buildings'
import { BUILDING_CATEGORY_META } from '@/lib/categories'
import { isValidSlug, slugify } from '@/lib/slug'
import { deleteByUrl, MEDIA_FOLDERS, uploadPanorama } from '@/lib/storage'
import { useToast } from '@/lib/toast-context'
import { BUILDING_CATEGORIES } from '@/types/database'
import type { BuildingCategory, BuildingInsert } from '@/types/database'
import { Field, FormSection, INPUT_CLASSES } from '@/components/form/Field'
import { CategoryPicker } from '@/components/form/CategoryPicker'
import { DescriptionTabs, type DescriptionLang } from '@/components/form/DescriptionTabs'
import { PhotoUploader } from '@/components/form/PhotoUploader'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

/**
 * Mapbox GL is around 1.5 MB — bigger than the rest of the dashboard put
 * together. Loading it separately lets the admin start typing the name and
 * description immediately, while the map engine arrives in the background.
 */
const MapPicker = lazy(() =>
  import('@/components/form/MapPicker').then((module) => ({ default: module.MapPicker })),
)

interface FormState {
  name: string
  slug: string
  category: BuildingCategory
  short_desc: string
  description: string
  description_hi: string
  description_sa: string
  latitude: number | null
  longitude: number | null
  floor_count: string
  capacity: string
  opens_at: string
  closes_at: string
  contact: string
  photos: string[]
  cover_photo: string | null
  video_url: string
  panorama_url: string | null
  is_accessible: boolean
  is_active: boolean
}

const EMPTY_FORM: FormState = {
  name: '',
  slug: '',
  category: 'academic',
  short_desc: '',
  description: '',
  description_hi: '',
  description_sa: '',
  latitude: null,
  longitude: null,
  floor_count: '',
  capacity: '',
  opens_at: '',
  closes_at: '',
  contact: '',
  photos: [],
  cover_photo: null,
  video_url: '',
  panorama_url: null,
  is_accessible: false,
  is_active: true,
}

type Errors = Partial<Record<keyof FormState, string>>

/** Postgres `time` comes back as HH:MM:SS; <input type="time"> wants HH:MM. */
function toTimeInput(value: string | null): string {
  return value ? value.slice(0, 5) : ''
}

/** Empty string means "not set", which is NULL rather than an empty value. */
function orNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export default function BuildingFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { show } = useToast()

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Errors>({})
  const [loading, setLoading] = useState(isEdit)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploadingPanorama, setUploadingPanorama] = useState(false)

  /**
   * Photos are uploaded to `buildings/<id>/…` before the row exists, so a new
   * building needs its id up front. Generating it here — rather than letting
   * Postgres default it — means one id for both storage and the insert, with
   * no second pass to move files afterwards.
   */
  const recordIdRef = useRef(id ?? crypto.randomUUID())
  const recordId = recordIdRef.current

  /** Photos already saved, so we know which removals must be cleaned up. */
  const originalPhotosRef = useRef<string[]>([])
  /** True once the admin edits the slug, after which we stop deriving it. */
  const slugTouchedRef = useRef(isEdit)

  useEffect(() => {
    if (!id) return

    let cancelled = false
    setLoading(true)

    fetchBuilding(id)
      .then((building) => {
        if (cancelled) return
        originalPhotosRef.current = building.photos
        setForm({
          name: building.name,
          slug: building.slug,
          category: building.category,
          short_desc: building.short_desc ?? '',
          description: building.description ?? '',
          description_hi: building.description_hi ?? '',
          description_sa: building.description_sa ?? '',
          latitude: building.latitude,
          longitude: building.longitude,
          floor_count: building.floor_count?.toString() ?? '',
          capacity: building.capacity ?? '',
          opens_at: toTimeInput(building.opens_at),
          closes_at: toTimeInput(building.closes_at),
          contact: building.contact ?? '',
          photos: building.photos,
          cover_photo: building.cover_photo,
          video_url: building.video_url ?? '',
          panorama_url: building.panorama_url,
          is_accessible: building.is_accessible,
          is_active: building.is_active,
        })
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setLoadError(caught instanceof Error ? caught.message : 'Could not load this building.')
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
      // Derive the slug until the admin takes it over. slugify() returns '' for
      // Devanagari, so we keep the old slug rather than clearing it.
      slug: slugTouchedRef.current ? current.slug : slugify(name) || current.slug,
    }))
    setErrors((current) => ({ ...current, name: undefined, slug: undefined }))
  }

  const markerColor = useMemo(
    () => BUILDING_CATEGORY_META[form.category].color,
    [form.category],
  )

  function validate(): boolean {
    const next: Errors = {}

    if (!form.name.trim()) next.name = 'A name is required.'
    if (!form.slug.trim()) {
      next.slug = 'A web address is required.'
    } else if (!isValidSlug(form.slug)) {
      next.slug = 'Use lowercase letters, numbers and single hyphens, e.g. chaitanya-bhawan.'
    }
    if (form.latitude === null || form.longitude === null) {
      next.latitude = 'Click the map to place this building’s pin.'
    }
    if (form.floor_count !== '' && Number(form.floor_count) < 0) {
      next.floor_count = 'Floors cannot be negative.'
    }
    if (form.opens_at && form.closes_at && form.opens_at >= form.closes_at) {
      next.closes_at = 'Closing time must be after opening time.'
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handlePanorama(file: File | undefined) {
    if (!file) return
    setUploadingPanorama(true)
    try {
      const url = await uploadPanorama(file, MEDIA_FOLDERS.buildings, recordId)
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

    setSaving(true)

    const payload: BuildingInsert = {
      id: recordId,
      slug: form.slug.trim(),
      name: form.name.trim(),
      category: form.category,
      short_desc: orNull(form.short_desc),
      description: orNull(form.description),
      description_hi: orNull(form.description_hi),
      description_sa: orNull(form.description_sa),
      latitude: form.latitude!,
      longitude: form.longitude!,
      floor_count: form.floor_count === '' ? null : Number(form.floor_count),
      capacity: orNull(form.capacity),
      opens_at: orNull(form.opens_at),
      closes_at: orNull(form.closes_at),
      contact: orNull(form.contact),
      photos: form.photos,
      cover_photo: form.cover_photo,
      video_url: orNull(form.video_url),
      panorama_url: form.panorama_url,
      is_accessible: form.is_accessible,
      is_active: form.is_active,
    }

    try {
      if (isEdit && id) {
        await updateBuilding(id, payload)
      } else {
        await createBuilding(payload)
      }

      // Only once the row is safely written: photos dropped from the form are
      // now genuinely unreferenced, so their files can go.
      const removed = originalPhotosRef.current.filter((url) => !form.photos.includes(url))
      if (removed.length > 0) {
        try {
          await deleteByUrl(...removed)
        } catch {
          // Unreferenced files waste a little quota; the save itself succeeded.
        }
      }

      show(`"${payload.name}" was saved.`)
      navigate('/buildings')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not save this building.'
      show(message, 'error')
      if (message.toLowerCase().includes('slug')) {
        setErrors((current) => ({ ...current, slug: message }))
      }
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <SkeletonGroup label="Loading building">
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
            <p className="font-medium">Could not load this building</p>
            <p className="mt-0.5 text-clay/85">{loadError}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <BackLink />

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">{isEdit ? 'Edit building' : 'Add building'}</h1>
          <p className="mt-1 text-sm text-muted">
            {isEdit
              ? 'Changes go live in the mobile app as soon as you save.'
              : 'Everything except the name, web address and map pin can be filled in later.'}
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2 disabled:opacity-55"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Save className="size-4" aria-hidden />
          )}
          {saving ? 'Saving…' : 'Save building'}
        </button>
      </div>

      <div className="mt-6 space-y-6">
        <FormSection title="Basics">
          <Field label="Name" required error={errors.name}>
            {(props) => (
              <input
                {...props}
                type="text"
                value={form.name}
                onChange={(event) => handleNameChange(event.target.value)}
                placeholder="[BUILDING NAME]"
                className={INPUT_CLASSES}
              />
            )}
          </Field>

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
                  placeholder="building-name"
                  className={`${INPUT_CLASSES} font-mono`}
                />
                {form.slug && isValidSlug(form.slug) && (
                  <p className="mt-1.5 font-mono text-xs text-muted">
                    dsvvgps://building/{form.slug}
                  </p>
                )}
              </div>
            )}
          </Field>

          <Field label="Category" required>
            {() => (
              <CategoryPicker
                value={form.category}
                categories={BUILDING_CATEGORIES}
                meta={BUILDING_CATEGORY_META}
                onChange={(category) => update('category', category)}
              />
            )}
          </Field>

          <Field
            label="Short description"
            hint="One line, shown on the map card."
            error={errors.short_desc}
          >
            {(props) => (
              <input
                {...props}
                type="text"
                value={form.short_desc}
                onChange={(event) => update('short_desc', event.target.value)}
                maxLength={120}
                placeholder="Girls’ hostel with 400 rooms"
                className={INPUT_CLASSES}
              />
            )}
          </Field>
        </FormSection>

        <FormSection
          title="Location"
          description="Click the map to drop the pin. Drag it to fine-tune, and switch to satellite to line it up with the roof."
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
              markerColor={markerColor}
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
              sa: form.description_sa,
            }}
            onChange={(key: DescriptionLang, value) => {
              const field =
                key === 'en' ? 'description' : key === 'hi' ? 'description_hi' : 'description_sa'
              update(field, value)
            }}
          />
        </FormSection>

        <FormSection
          title="Photos"
          description="The cover photo appears on the map card; the rest form the gallery."
        >
          <PhotoUploader
            photos={form.photos}
            coverPhoto={form.cover_photo}
            folder={MEDIA_FOLDERS.buildings}
            recordId={recordId}
            onPhotosChange={(photos) => update('photos', photos)}
            onCoverChange={(cover) => update('cover_photo', cover)}
            title={form.name}
            category={form.category}
          />
        </FormSection>

        <FormSection title="Details" description="All optional — fill these in as you gather them.">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Number of floors" error={errors.floor_count}>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min={0}
                  value={form.floor_count}
                  onChange={(event) => update('floor_count', event.target.value)}
                  className={INPUT_CLASSES}
                />
              )}
            </Field>

            <Field label="Capacity" hint="Free text, e.g. “400 students”.">
              {(props) => (
                <input
                  {...props}
                  type="text"
                  value={form.capacity}
                  onChange={(event) => update('capacity', event.target.value)}
                  className={INPUT_CLASSES}
                />
              )}
            </Field>

            <Field label="Opens at">
              {(props) => (
                <input
                  {...props}
                  type="time"
                  value={form.opens_at}
                  onChange={(event) => update('opens_at', event.target.value)}
                  className={INPUT_CLASSES}
                />
              )}
            </Field>

            <Field label="Closes at" error={errors.closes_at}>
              {(props) => (
                <input
                  {...props}
                  type="time"
                  value={form.closes_at}
                  onChange={(event) => update('closes_at', event.target.value)}
                  className={INPUT_CLASSES}
                />
              )}
            </Field>

            <Field label="Contact" hint="Phone number or extension.">
              {(props) => (
                <input
                  {...props}
                  type="text"
                  value={form.contact}
                  onChange={(event) => update('contact', event.target.value)}
                  className={INPUT_CLASSES}
                />
              )}
            </Field>

            <Field
              label="Video link"
              hint="A YouTube link — videos are never uploaded, to stay inside the free storage tier."
            >
              {(props) => (
                <input
                  {...props}
                  type="url"
                  value={form.video_url}
                  onChange={(event) => update('video_url', event.target.value)}
                  placeholder="https://youtube.com/watch?v=…"
                  className={INPUT_CLASSES}
                />
              )}
            </Field>
          </div>

          <Field
            label="360° panorama"
            hint="A single equirectangular image for the virtual tour."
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
            label="Wheelchair accessible"
            description="A step-free route to this building exists."
            checked={form.is_accessible}
            onChange={(checked) => update('is_accessible', checked)}
          />
          <Toggle
            label="Visible to visitors"
            description="Turn this off to hide the building from the mobile app while you finish its details."
            checked={form.is_active}
            onChange={(checked) => update('is_active', checked)}
          />
        </FormSection>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          to="/buildings"
          className="rounded-xl border border-line bg-white px-4 py-2.5 text-center text-sm font-medium transition hover:bg-paper"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saving}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2 disabled:opacity-55"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Save className="size-4" aria-hidden />
          )}
          {saving ? 'Saving…' : 'Save building'}
        </button>
      </div>
    </form>
  )
}

function BackLink() {
  return (
    <Link
      to="/buildings"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-indigo"
    >
      <ArrowLeft className="size-4" aria-hidden />
      All buildings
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
        className="mt-0.5 size-4 shrink-0 accent-indigo"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{description}</span>
      </span>
    </label>
  )
}
