import { lazy, Suspense, useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2, MapPinOff, Save, TriangleAlert } from 'lucide-react'
import {
  createHelpPoint,
  fetchHelpPoint,
  HELP_KIND_DETAILS,
  HelpPointsTableMissing,
  PHONE_PATTERN,
  updateHelpPoint,
} from '@/lib/help-points'
import { useToast } from '@/lib/toast-context'
import { createDraftTracker, DraftTrackerContext } from '@/lib/translation-drafts'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { HELP_POINT_KINDS, type HelpPointInsert, type HelpPointKind } from '@/types/database'
import { Field, FieldSet, FormSection, INPUT_CLASSES } from '@/components/form/Field'
import { BilingualField } from '@/components/form/BilingualField'
import { HELP_KIND_ICONS } from '@/components/HelpKindIcon'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

const MapPicker = lazy(() =>
  import('@/components/form/MapPicker').then((module) => ({ default: module.MapPicker })),
)

/** Accent, not a category colour: a help point is not a kind of building. */
const MARKER_COLOR = 'var(--color-accent)'

interface FormState {
  kind: HelpPointKind
  name: string
  name_hi: string
  phone: string
  hours: string
  hours_hi: string
  note: string
  note_hi: string
  latitude: number | null
  longitude: number | null
  is_active: boolean
}

const EMPTY_FORM: FormState = {
  kind: 'gate',
  name: '',
  name_hi: '',
  phone: '',
  hours: '',
  hours_hi: '',
  note: '',
  note_hi: '',
  latitude: null,
  longitude: null,
  is_active: true,
}

type Errors = Partial<Record<keyof FormState, string>>

function orNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export default function HelpPointFormPage() {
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

  useEffect(() => {
    if (!id) return

    let cancelled = false
    setLoading(true)

    fetchHelpPoint(id)
      .then((point) => {
        if (cancelled) return
        setForm({
          kind: point.kind,
          name: point.name,
          name_hi: point.name_hi ?? '',
          phone: point.phone ?? '',
          hours: point.hours ?? '',
          hours_hi: point.hours_hi ?? '',
          note: point.note ?? '',
          note_hi: point.note_hi ?? '',
          latitude: point.latitude,
          longitude: point.longitude,
          is_active: point.is_active,
        })
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setLoadError(caught instanceof Error ? caught.message : 'Could not load this help point.')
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

  const details = HELP_KIND_DETAILS[form.kind]
  const pinned = form.latitude !== null && form.longitude !== null

  function validate(): boolean {
    const next: Errors = {}
    const phone = form.phone.trim()

    if (!form.name.trim()) next.name = 'A name is required.'
    if (phone && !PHONE_PATTERN.test(phone)) {
      next.phone = 'Use digits, with spaces or hyphens between groups and an optional + at the start.'
    }
    if (details.needsLocation && !pinned) {
      next.latitude = `Click the map to place this ${details.label.toLowerCase()} — visitors find it by walking there.`
    } else if (!phone && !pinned) {
      next.phone = 'Add a phone number, a pin on the map, or both.'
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

    const payload: HelpPointInsert = {
      kind: form.kind,
      name: form.name.trim(),
      name_hi: orNull(form.name_hi),
      phone: orNull(form.phone),
      hours: orNull(form.hours),
      hours_hi: orNull(form.hours_hi),
      note: orNull(form.note),
      note_hi: orNull(form.note_hi),
      latitude: form.latitude,
      longitude: form.longitude,
      is_active: form.is_active,
    }

    try {
      if (isEdit && id) {
        await updateHelpPoint(id, payload)
      } else {
        await createHelpPoint(payload)
      }
      show(`"${payload.name}" was saved.`)
      navigate('/help-points')
    } catch (caught) {
      show(
        caught instanceof HelpPointsTableMissing
          ? 'The help points table has not been created yet — see the Help points page.'
          : caught instanceof Error
            ? caught.message
            : 'Could not save this help point.',
        'error',
      )
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <SkeletonGroup label="Loading help point">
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
            <p className="font-medium">Could not load this help point</p>
            <p className="mt-0.5 text-clay/85">{loadError}</p>
          </div>
        </div>
      </div>
    )
  }

  const saveButton = (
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
      {saving ? 'Saving…' : 'Save help point'}
    </button>
  )

  return (
    <DraftTrackerContext.Provider value={draftTracker}>
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      <BackLink />

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">{isEdit ? 'Edit help point' : 'Add help point'}</h1>
          <p className="mt-1 text-sm text-muted">
            Shown on the app’s Help screen to someone lost or in trouble on campus.
          </p>
        </div>
        {saveButton}
      </div>

      <div className="mt-6 space-y-6">
        <FormSection title="What it is">
          <FieldSet legend="Kind" hint={details.description}>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {HELP_POINT_KINDS.map((kind) => {
                const Icon = HELP_KIND_ICONS[kind]
                const selected = form.kind === kind
                return (
                  <label
                    key={kind}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                      selected
                        ? 'border-brand bg-brand/8 font-medium text-brand'
                        : 'border-line bg-white hover:border-brand/30'
                    }`}
                  >
                    <input
                      type="radio"
                      name="kind"
                      value={kind}
                      checked={selected}
                      onChange={() => update('kind', kind)}
                      className="sr-only"
                    />
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {HELP_KIND_DETAILS[kind].label}
                  </label>
                )
              })}
            </div>
          </FieldSet>

          <BilingualField
            label="Name"
            required
            error={errors.name}
            english={form.name}
            hindi={form.name_hi}
            onEnglishChange={(value) => update('name', value)}
            onHindiChange={(value) => update('name_hi', value)}
            placeholder="[NAME — e.g. Main gate]"
          />
        </FormSection>

        <FormSection
          title="How to reach it"
          description="A phone number, a pin on the map, or both. Gates, water, toilets, parking and ATMs need a pin; a security or medical number can stand on its own."
        >
          <Field
            label="Phone number"
            hint="Dialled exactly as written. Only enter a number DSVV has confirmed."
            error={errors.phone}
          >
            {(props) => (
              <input
                {...props}
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(event) => update('phone', event.target.value)}
                placeholder="[PHONE NUMBER]"
                className={`${INPUT_CLASSES} max-w-xs tabular-nums`}
              />
            )}
          </Field>

          <BilingualField
            label="Hours"
            hint="When it is open or answered. Leave empty if you are not sure."
            english={form.hours}
            hindi={form.hours_hi}
            onEnglishChange={(value) => update('hours', value)}
            onHindiChange={(value) => update('hours_hi', value)}
            placeholder="Open 24 hours"
            placeholderHindi="24 घंटे खुला"
          />

          <BilingualField
            label="How to find it"
            hint="One line a visitor can follow once they are close."
            english={form.note}
            hindi={form.note_hi}
            onEnglishChange={(value) => update('note', value)}
            onHindiChange={(value) => update('note_hi', value)}
            placeholder="[HOW TO FIND IT]"
          />

          <div>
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
                  setErrors((current) => ({ ...current, latitude: undefined, phone: undefined }))
                }}
              />
            </Suspense>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              {errors.latitude ? (
                <p role="alert" className="text-xs text-clay">
                  {errors.latitude}
                </p>
              ) : (
                <p className="text-xs text-muted">
                  {pinned ? 'Pinned. Click elsewhere on the map to move it.' : 'Click the map to drop a pin.'}
                </p>
              )}
              {pinned && !details.needsLocation && (
                <button
                  type="button"
                  onClick={() => {
                    update('latitude', null)
                    update('longitude', null)
                  }}
                  className="flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-clay"
                >
                  <MapPinOff className="size-3.5" aria-hidden />
                  Remove pin — phone only
                </button>
              )}
            </div>
          </div>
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
                Turn this off to hide it from the app while a number is being confirmed.
              </span>
            </span>
          </label>
        </FormSection>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          to="/help-points"
          className="rounded-xl border border-line bg-white px-4 py-2.5 text-center text-sm font-medium transition hover:bg-paper"
        >
          Cancel
        </Link>
        {saveButton}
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
      to="/help-points"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand"
    >
      <ArrowLeft className="size-4" aria-hidden />
      All help points
    </Link>
  )
}
