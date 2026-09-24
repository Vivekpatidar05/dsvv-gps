import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardCheck, Eye, Languages, ScanFace, Sparkles, TriangleAlert } from 'lucide-react'
import { fetchBuildings } from '@/lib/buildings'
import { fetchTouristSpots } from '@/lib/tourist-spots'
import { fetchPhotoSpots } from '@/lib/photo-spots'
import { fetchViewCounts } from '@/lib/content-data'
import {
  buildingCompleteness,
  fixFirst,
  photoSpotCompleteness,
  touristSpotCompleteness,
  type Completeness,
} from '@/lib/completeness'
import { formatNumber } from '@/lib/format'
import { useCampusIntelligence } from '@/hooks/useCampusIntelligence'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { EmptyState } from '@/components/EmptyState'

type Kind = 'building' | 'spot' | 'photo'

interface Page {
  id: string
  kind: Kind
  name: string
  editPath: string
  completeness: Completeness
  views: number
  hindiName: boolean
}

const KIND_LABEL: Record<Kind, string> = {
  building: 'Building',
  spot: 'Tourist spot',
  photo: 'Photo spot',
}

/** Views over this window decide the order. */
const VIEW_DAYS = 90

function ScoreBar({ score }: { score: number }) {
  const tone = score >= 80 ? 'bg-teal' : score >= 50 ? 'bg-hostel' : 'bg-clay'
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${score}%` }} />
      </div>
      <span className="tabular text-xs font-medium">{score}%</span>
    </div>
  )
}

/**
 * Where the content is thin, and which page to fix first.
 *
 * Every place page is scored against what a visitor's page shows (see
 * lib/completeness.ts), then ranked by how often visitors open it times what
 * it lacks — so an hour of staff time goes where the most visitors will
 * notice it. Hindi drafts, photo checks and face blurring live on the edit
 * forms themselves.
 */
export default function ContentStudioPage() {
  const campus = useCampusIntelligence()
  const [pages, setPages] = useState<Page[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (campus === 'checking') return
    let cancelled = false
    const extras = campus === 'ready'
    Promise.all([
      fetchBuildings(),
      fetchTouristSpots(),
      fetchPhotoSpots(),
      fetchViewCounts(new Date(Date.now() - VIEW_DAYS * 86_400_000)),
    ])
      .then(([buildings, spots, photos, views]) => {
        if (cancelled) return
        setPages([
          ...buildings.map((building) => ({
            id: building.id,
            kind: 'building' as const,
            name: building.name,
            editPath: `/buildings/${building.id}/edit`,
            completeness: buildingCompleteness(building, extras),
            views: views.get(building.id) ?? 0,
            hindiName: Boolean(building.name_hi?.trim()),
          })),
          ...spots.map((spot) => ({
            id: spot.id,
            kind: 'spot' as const,
            name: spot.name,
            editPath: `/tourist-spots/${spot.id}/edit`,
            completeness: touristSpotCompleteness(spot),
            views: views.get(spot.id) ?? 0,
            hindiName: Boolean(spot.name_hi?.trim()),
          })),
          ...photos.map((photo) => ({
            id: photo.id,
            kind: 'photo' as const,
            name: photo.name,
            editPath: `/photo-spots/${photo.id}/edit`,
            completeness: photoSpotCompleteness(photo, extras),
            views: views.get(photo.id) ?? 0,
            hindiName: Boolean(photo.name_hi?.trim()),
          })),
        ])
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not load the places.')
      })
    return () => {
      cancelled = true
    }
  }, [campus])

  const queue = useMemo(
    () =>
      pages
        ? fixFirst(pages.map((page) => ({ item: page, completeness: page.completeness, views: page.views }))).slice(0, 15)
        : [],
    [pages],
  )

  const summary = useMemo(() => {
    if (!pages || pages.length === 0) return null
    const average = Math.round(pages.reduce((sum, page) => sum + page.completeness.score, 0) / pages.length)
    const complete = pages.filter((page) => page.completeness.score === 100).length
    const hindi = pages.filter((page) => page.hindiName).length
    const narrated = pages.filter((page) =>
      page.completeness.checks.some((check) => check.key === 'description' && check.done === 1),
    ).length
    return { average, complete, hindi, narrated, total: pages.length }
  }, [pages])

  return (
    <div>
      <div>
        <h1 className="text-2xl">Content studio</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          How complete each place’s page is in the app, and which to improve first: the pages
          visitors open most, with the most missing.
        </p>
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

      {!pages && !error ? (
        <SkeletonGroup label="Scoring pages">
          <Skeleton className="mt-6 h-28 rounded-card" />
          <Skeleton className="mt-6 h-96 rounded-card" />
        </SkeletonGroup>
      ) : summary ? (
        <>
          <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Average completeness', value: `${summary.average}%`, hint: `${summary.total} places` },
              { label: 'Complete pages', value: formatNumber(summary.complete), hint: `of ${summary.total}` },
              { label: 'Hindi names', value: `${Math.round((100 * summary.hindi) / summary.total)}%`, hint: `${summary.hindi} of ${summary.total}` },
              { label: 'Full narrations', value: `${Math.round((100 * summary.narrated) / summary.total)}%`, hint: '300 characters or more' },
            ].map((card) => (
              <div key={card.label} className="rounded-card bg-white p-5 shadow-soft">
                <p className="text-sm text-muted">{card.label}</p>
                <p className="tabular mt-2 text-3xl font-semibold">{card.value}</p>
                <p className="mt-1 text-xs text-muted">{card.hint}</p>
              </div>
            ))}
          </section>

          <section className="mt-6 rounded-card bg-white shadow-soft">
            <header className="border-b border-line px-5 py-4">
              <h2 className="flex items-center gap-2 text-base">
                <ClipboardCheck className="size-4 text-accent" aria-hidden />
                Fix these first
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Views in the last {VIEW_DAYS} days × what is missing. Each fix raises what the most
                visitors see.
              </p>
            </header>
            {queue.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="Every page is complete"
                description="Nothing is missing anywhere. New places will appear here as they are added."
              />
            ) : (
              <ul className="divide-y divide-line">
                {queue.map(({ item, completeness }, index) => (
                  <li key={`${item.kind}:${item.id}`} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
                    <span className="tabular w-5 text-sm text-muted">{index + 1}</span>
                    <div className="min-w-48 flex-1">
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        {KIND_LABEL[item.kind]}
                        <span aria-hidden>·</span>
                        <Eye className="size-3" aria-hidden />
                        {formatNumber(item.views)} {item.views === 1 ? 'view' : 'views'}
                      </p>
                    </div>
                    <ScoreBar score={completeness.score} />
                    <div className="flex min-w-0 flex-[2] flex-wrap gap-1.5">
                      {completeness.missing.slice(0, 3).map((check) => (
                        <span key={check.key} className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">
                          {check.done > 0 ? `${check.label} (too short)` : check.label}
                        </span>
                      ))}
                      {completeness.missing.length > 3 && (
                        <span className="px-1 text-[11px] text-muted">+{completeness.missing.length - 3} more</span>
                      )}
                    </div>
                    <Link
                      to={item.editPath}
                      className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium transition hover:border-brand/30 hover:text-brand"
                    >
                      Improve
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-card bg-white p-5 shadow-soft">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <Languages className="size-4 text-accent" aria-hidden />
                Hindi drafts
              </h3>
              <p className="mt-1 text-sm text-muted">
                On every form, “Draft Hindi” beside a Hindi box writes a first translation of the
                English for you to correct. A draft nobody has read is flagged, and the form asks
                before saving one.
              </p>
            </div>
            <div className="rounded-card bg-white p-5 shadow-soft">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <ScanFace className="size-4 text-accent" aria-hidden />
                Photo checks
              </h3>
              <p className="mt-1 text-sm text-muted">
                Every photo uploaded is checked for blur, poor light and size, and people’s faces
                are found and blurred before it is saved — you see each one and can change it.
              </p>
            </div>
          </section>
        </>
      ) : (
        <EmptyState
          icon={ClipboardCheck}
          title="No places yet"
          description="Add buildings, tourist spots and photo spots, and their pages are scored here."
          action={{ label: 'Add a building', to: '/buildings/new' }}
        />
      )}
    </div>
  )
}
