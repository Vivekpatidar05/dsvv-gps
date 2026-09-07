import {
  Accessibility,
  ArrowUpDown,
  Banknote,
  BookOpen,
  GlassWater,
  SquareParking,
  Stethoscope,
  Toilet,
  Utensils,
  Wifi,
  type LucideIcon,
} from 'lucide-react'

/**
 * The vocabularies behind the richer building fields.
 *
 * Every one of these stores a stable English key, never the words shown to
 * anyone. The app renders 'Drinking water' or 'पीने का पानी' from the same
 * stored `drinking_water`; storing the label instead would leave the row
 * untranslatable and would break the moment someone reworded it. It also means
 * this dashboard and the mobile app must agree on the keys, which is why the
 * two files are deliberate mirrors of each other.
 */

export const FACILITIES = [
  { key: 'drinking_water', label: 'Drinking water', icon: GlassWater },
  { key: 'toilets', label: 'Toilets', icon: Toilet },
  { key: 'lift', label: 'Lift', icon: ArrowUpDown },
  { key: 'ramp', label: 'Wheelchair ramp', icon: Accessibility },
  { key: 'parking', label: 'Parking', icon: SquareParking },
  { key: 'wifi', label: 'Wi-Fi', icon: Wifi },
  { key: 'canteen', label: 'Canteen', icon: Utensils },
  { key: 'atm', label: 'ATM', icon: Banknote },
  { key: 'medical', label: 'Medical room', icon: Stethoscope },
  { key: 'library', label: 'Library', icon: BookOpen },
] as const satisfies readonly { key: string; label: string; icon: LucideIcon }[]

export type FacilityKey = (typeof FACILITIES)[number]['key']

/** Monday first: the week as the notice board outside a building writes it. */
export const WEEKDAYS = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
] as const

export type WeekdayKey = (typeof WEEKDAYS)[number]['key']

export const ENTRY_RULES = [
  { key: 'open', label: 'Open to visitors', hint: 'Anyone may walk in during opening hours.' },
  { key: 'permission', label: 'Permission needed', hint: 'Ask at the office or the gate first.' },
  { key: 'residents', label: 'Residents only', hint: 'Not open to visitors at all.' },
] as const

export type EntryRule = (typeof ENTRY_RULES)[number]['key']

/** One row of the floor guide: which floor, and what is on it. */
export interface FloorGuideEntry {
  floor: string
  use: string
  /**
   * The Hindi of the two above, kept inside the same entry rather than in a
   * parallel column: a floor and its translation cannot then drift apart when
   * one of them is reordered or removed.
   */
  floor_hi?: string
  use_hi?: string
}

/**
 * Read `floor_guide` back out of jsonb.
 *
 * jsonb is `unknown` as far as the client is concerned, and this column is
 * edited by hand in a form that has changed shape once already. Anything that
 * is not a usable row is dropped rather than thrown over, because a malformed
 * entry must never be the reason a visitor cannot open a building's page.
 */
export function parseFloorGuide(value: unknown): FloorGuideEntry[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return []

    const { floor, use, floor_hi: floorHi, use_hi: useHi } = entry as Record<string, unknown>
    if (typeof floor !== 'string' || typeof use !== 'string') return []
    if (floor.trim() === '' && use.trim() === '') return []

    const text = (value: unknown) =>
      typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined

    return [
      {
        floor: floor.trim(),
        use: use.trim(),
        floor_hi: text(floorHi),
        use_hi: text(useHi),
      },
    ]
  })
}
