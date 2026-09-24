/**
 * How complete each place's page is, and which to fix first.
 *
 * Every place is scored out of 100 against what a visitor's page shows:
 * each piece of content carries a weight for how much its absence costs a
 * visitor — a missing narration costs more than a missing contact number.
 * Places are then ranked by how often visitors open them times what is
 * missing, so staff time goes where visitors will notice it.
 *
 * Checks that depend on a database update (outlines, photo directions) only
 * count once it has been run; the score is out of the checks that apply.
 *
 * Pure, and checked by scripts/test-completeness.mjs.
 */

export interface ContentCheck {
  key: string
  /** What to add, in the words of the form that adds it. */
  label: string
  weight: number
  /** 0 missing, 1 done; in between for "there, but too thin". */
  done: number
}

export interface Completeness {
  /** 0–100. */
  score: number
  checks: ContentCheck[]
  /** Unfinished checks, heaviest first. */
  missing: ContentCheck[]
}

/** A narration shorter than this is a caption, not a guide. */
export const FULL_NARRATION = 300
/** …and one shorter than this barely counts at all. */
export const THIN_NARRATION = 120

const filled = (value: string | null | undefined) => Boolean(value && value.trim() !== '')

function narration(value: string | null | undefined): number {
  const length = value?.trim().length ?? 0
  if (length >= FULL_NARRATION) return 1
  if (length >= THIN_NARRATION) return 0.5
  return 0
}

function score(checks: ContentCheck[]): Completeness {
  const total = checks.reduce((sum, check) => sum + check.weight, 0)
  const got = checks.reduce((sum, check) => sum + check.weight * check.done, 0)
  return {
    score: total > 0 ? Math.round((100 * got) / total) : 100,
    checks,
    missing: checks
      .filter((check) => check.done < 1)
      .sort((a, b) => b.weight * (1 - b.done) - a.weight * (1 - a.done)),
  }
}

const isFramedCover = (url: string | null) => Boolean(url && /\/cover_[^/]+$/.test(url))

export interface BuildingContent {
  name_hi: string | null
  short_desc: string | null
  short_desc_hi: string | null
  description: string | null
  description_hi: string | null
  photos: string[]
  cover_photo: string | null
  opens_at: string | null
  floor_count: number | null
  landmark: string | null
  nearest_gate: string | null
  entry_rule: string | null
  facilities: string[]
  departments: string[]
  in_charge: string | null
  contact: string | null
  email: string | null
  alt_names: string[]
  outline?: unknown
}

export function buildingCompleteness(building: BuildingContent, shapes: boolean): Completeness {
  const checks: ContentCheck[] = [
    { key: 'name_hi', label: 'Hindi name', weight: 8, done: Number(filled(building.name_hi)) },
    { key: 'short_desc', label: 'Short description', weight: 8, done: Number((building.short_desc?.trim().length ?? 0) >= 30) },
    { key: 'short_desc_hi', label: 'Hindi short description', weight: 5, done: Number(filled(building.short_desc_hi)) },
    { key: 'description', label: `Narration of ${FULL_NARRATION}+ characters`, weight: 15, done: narration(building.description) },
    { key: 'description_hi', label: 'Hindi narration', weight: 10, done: narration(building.description_hi) },
    { key: 'cover', label: 'Framed cover photo', weight: 8, done: Number(isFramedCover(building.cover_photo)) },
    { key: 'photos', label: 'At least three photos', weight: 8, done: Math.min(1, building.photos.length / 3) },
    { key: 'hours', label: 'Opening hours', weight: 5, done: Number(filled(building.opens_at)) },
    { key: 'floors', label: 'Number of floors', weight: 3, done: Number(building.floor_count !== null) },
    { key: 'finding', label: 'Landmark or nearest gate', weight: 5, done: Number(filled(building.landmark) || filled(building.nearest_gate)) },
    { key: 'entry', label: 'Entry rule', weight: 4, done: Number(filled(building.entry_rule)) },
    { key: 'facilities', label: 'Facilities', weight: 4, done: Number(building.facilities.length > 0) },
    { key: 'people', label: 'Departments or person in charge', weight: 4, done: Number(building.departments.length > 0 || filled(building.in_charge)) },
    { key: 'contact', label: 'Phone or email', weight: 5, done: Number(filled(building.contact) || filled(building.email)) },
    { key: 'alt_names', label: 'Other names people use', weight: 3, done: Number(building.alt_names.length > 0) },
  ]
  if (shapes) {
    checks.push({ key: 'outline', label: 'Outline, for the 3D map and shade', weight: 5, done: Number(Array.isArray(building.outline) && building.outline.length >= 3) })
  }
  return score(checks)
}

export interface TouristSpotContent {
  name_hi: string | null
  short_desc: string | null
  short_desc_hi: string | null
  description: string | null
  description_hi: string | null
  spiritual_significance: string | null
  spiritual_significance_hi: string | null
  historical_period: string | null
  best_visit_time: string | null
  best_visit_time_hi: string | null
  dress_code: string | null
  dress_code_hi: string | null
  photos: string[]
  cover_photo: string | null
  panorama_url: string | null
}

export function touristSpotCompleteness(spot: TouristSpotContent): Completeness {
  return score([
    { key: 'name_hi', label: 'Hindi name', weight: 8, done: Number(filled(spot.name_hi)) },
    { key: 'short_desc', label: 'Short description', weight: 8, done: Number((spot.short_desc?.trim().length ?? 0) >= 30) },
    { key: 'short_desc_hi', label: 'Hindi short description', weight: 5, done: Number(filled(spot.short_desc_hi)) },
    { key: 'description', label: `Narration of ${FULL_NARRATION}+ characters`, weight: 15, done: narration(spot.description) },
    { key: 'description_hi', label: 'Hindi narration', weight: 10, done: narration(spot.description_hi) },
    { key: 'significance', label: 'Spiritual significance', weight: 8, done: Number(filled(spot.spiritual_significance)) },
    { key: 'significance_hi', label: 'Hindi spiritual significance', weight: 5, done: Number(filled(spot.spiritual_significance_hi)) },
    { key: 'period', label: 'Historical period', weight: 4, done: Number(filled(spot.historical_period)) },
    { key: 'best_time', label: 'Best time to visit', weight: 5, done: Number(filled(spot.best_visit_time)) },
    { key: 'best_time_hi', label: 'Hindi best time to visit', weight: 3, done: Number(filled(spot.best_visit_time_hi)) },
    { key: 'dress', label: 'Dress code', weight: 5, done: Number(filled(spot.dress_code)) },
    { key: 'dress_hi', label: 'Hindi dress code', weight: 3, done: Number(filled(spot.dress_code_hi)) },
    { key: 'cover', label: 'Framed cover photo', weight: 8, done: Number(isFramedCover(spot.cover_photo)) },
    { key: 'photos', label: 'At least three photos', weight: 8, done: Math.min(1, spot.photos.length / 3) },
    { key: 'panorama', label: '360° panorama', weight: 5, done: Number(filled(spot.panorama_url)) },
  ])
}

export interface PhotoSpotContent {
  name_hi: string | null
  description: string | null
  description_hi: string | null
  best_time: string | null
  best_time_hi: string | null
  sample_photos: string[]
  facing_degrees?: number | null
}

export function photoSpotCompleteness(spot: PhotoSpotContent, directions: boolean): Completeness {
  const checks: ContentCheck[] = [
    { key: 'name_hi', label: 'Hindi name', weight: 10, done: Number(filled(spot.name_hi)) },
    { key: 'description', label: 'Description of 80+ characters', weight: 20, done: Number((spot.description?.trim().length ?? 0) >= 80) },
    { key: 'description_hi', label: 'Hindi description', weight: 15, done: Number(filled(spot.description_hi)) },
    { key: 'best_time', label: 'Best time', weight: 10, done: Number(filled(spot.best_time)) },
    { key: 'best_time_hi', label: 'Hindi best time', weight: 5, done: Number(filled(spot.best_time_hi)) },
    { key: 'photos', label: 'At least two sample photos', weight: 25, done: Math.min(1, spot.sample_photos.length / 2) },
  ]
  if (directions) {
    checks.push({ key: 'facing', label: 'Which way the camera faces', weight: 15, done: Number(typeof spot.facing_degrees === 'number') })
  }
  return score(checks)
}

export interface QueueEntry<T> {
  item: T
  completeness: Completeness
  views: number
  /** Views × what is missing: the order to fix things in. */
  priority: number
}

/**
 * Most-viewed, least-complete first. A place nobody has opened yet still
 * ranks by what it lacks — counted as one view — so a new, empty page is not
 * lost at the bottom behind a famous, finished one.
 */
export function fixFirst<T>(entries: { item: T; completeness: Completeness; views: number }[]): QueueEntry<T>[] {
  return entries
    .filter((entry) => entry.completeness.score < 100)
    .map((entry) => ({ ...entry, priority: (entry.views + 1) * (1 - entry.completeness.score / 100) }))
    .sort((a, b) => b.priority - a.priority || a.completeness.score - b.completeness.score)
}
