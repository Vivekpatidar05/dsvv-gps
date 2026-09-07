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
} from 'lucide-react-native'
import type { StrKey } from './i18n'

/**
 * The vocabularies behind the richer building fields.
 *
 * The database stores stable English keys and this table turns them into
 * whatever the reader has chosen — `drinking_water` becomes "Drinking water" or
 * "पीने का पानी" from the same row. That is the whole reason for the
 * indirection, and it is why the dashboard's copy of this file must keep the
 * same keys.
 *
 * Anything stored that is not listed here is dropped rather than shown raw: a
 * key added to the dashboard and not yet to the app would otherwise appear to a
 * visitor as `prayer_room`.
 */

export const FACILITIES = [
  { key: 'drinking_water', labelKey: 'facilityDrinkingWater', icon: GlassWater },
  { key: 'toilets', labelKey: 'facilityToilets', icon: Toilet },
  { key: 'lift', labelKey: 'facilityLift', icon: ArrowUpDown },
  { key: 'ramp', labelKey: 'facilityRamp', icon: Accessibility },
  { key: 'parking', labelKey: 'facilityParking', icon: SquareParking },
  { key: 'wifi', labelKey: 'facilityWifi', icon: Wifi },
  { key: 'canteen', labelKey: 'facilityCanteen', icon: Utensils },
  { key: 'atm', labelKey: 'facilityAtm', icon: Banknote },
  { key: 'medical', labelKey: 'facilityMedical', icon: Stethoscope },
  { key: 'library', labelKey: 'facilityLibrary', icon: BookOpen },
] as const satisfies readonly { key: string; labelKey: StrKey; icon: LucideIcon }[]

export type Facility = (typeof FACILITIES)[number]

/** Monday first, as the notice board outside a building writes it. */
export const WEEKDAYS = [
  { key: 'mon', labelKey: 'dayMon' },
  { key: 'tue', labelKey: 'dayTue' },
  { key: 'wed', labelKey: 'dayWed' },
  { key: 'thu', labelKey: 'dayThu' },
  { key: 'fri', labelKey: 'dayFri' },
  { key: 'sat', labelKey: 'daySat' },
  { key: 'sun', labelKey: 'daySun' },
] as const satisfies readonly { key: string; labelKey: StrKey }[]

export const ENTRY_RULES = [
  { key: 'open', labelKey: 'entryOpen' },
  { key: 'permission', labelKey: 'entryPermission' },
  { key: 'residents', labelKey: 'entryResidents' },
] as const satisfies readonly { key: string; labelKey: StrKey }[]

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
 * edited by hand. Anything that is not a usable row is dropped rather than
 * thrown over, because a malformed entry must never be the reason a visitor
 * cannot open a building's page.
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

/**
 * The facilities a row claims, in this file's order rather than the order they
 * happened to be ticked. Two buildings with the same amenities then show the
 * same row of icons, which is what makes them comparable at a glance.
 */
export function facilitiesOf(stored: string[] | null | undefined) {
  const chosen = new Set(stored ?? [])
  return FACILITIES.filter((facility) => chosen.has(facility.key))
}

/** The days a building is shut, in week order. */
export function closedDaysOf(stored: string[] | null | undefined) {
  const chosen = new Set(stored ?? [])
  return WEEKDAYS.filter((day) => chosen.has(day.key))
}

export function entryRuleOf(stored: string | null | undefined) {
  return ENTRY_RULES.find((rule) => rule.key === stored) ?? null
}
