import { supabase } from './supabase'
import type {
  HelpPoint,
  HelpPointInsert,
  HelpPointKind,
  HelpPointUpdate,
} from '@/types/database'

/**
 * Help points: what the mobile app's Help screen offers someone lost or in
 * trouble. Gates, help desks, security and medical are places to go or people
 * to call; the rest are essentials that stand outside any building. Water,
 * toilets and the like inside a building are ticked on the building instead.
 *
 * `needsLocation` marks the kinds a visitor can only use by walking to them —
 * a tap nobody can find is no use — and is enforced by the form. The others
 * may be a phone number alone, like a security control room.
 */
export const HELP_KIND_DETAILS: Record<
  HelpPointKind,
  { label: string; description: string; needsLocation: boolean }
> = {
  gate: {
    label: 'Gate',
    description: 'An entrance. Visitors can walk to it, and Plan My Visit can start from it.',
    needsLocation: true,
  },
  help_desk: {
    label: 'Help desk',
    description: 'Somewhere a visitor can ask in person, or a number they can call.',
    needsLocation: false,
  },
  security: {
    label: 'Security',
    description: 'A security post or control room. Its number is listed first in the app.',
    needsLocation: false,
  },
  medical: {
    label: 'Medical',
    description: 'A medical room or first-aid point, and its number if it has one.',
    needsLocation: false,
  },
  drinking_water: {
    label: 'Drinking water',
    description: 'A tap or cooler that is not inside a building.',
    needsLocation: true,
  },
  toilets: {
    label: 'Toilets',
    description: 'Toilets that are not inside a building.',
    needsLocation: true,
  },
  parking: {
    label: 'Parking',
    description: 'A parking area for visitors.',
    needsLocation: true,
  },
  atm: {
    label: 'ATM',
    description: 'A cash machine on campus.',
    needsLocation: true,
  },
}

/**
 * What the database accepts as a phone number, and so what a phone can dial:
 * digits, with spaces or hyphens between groups and an optional leading '+'.
 * The same pattern as the check constraint in schema.sql.
 */
export const PHONE_PATTERN = /^\+?[0-9][0-9 -]{2,19}$/

/**
 * Thrown when the table does not exist yet — migration 0006 has not been run.
 * The list page recognises it and says what to do, rather than showing a
 * database error to someone who has never seen SQL.
 */
export class HelpPointsTableMissing extends Error {}

function isMissingTable(error: { code?: string; message: string }): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /could not find the table|does not exist/i.test(error.message)
  )
}

function fail(error: { code?: string; message: string }): never {
  if (isMissingTable(error)) throw new HelpPointsTableMissing(error.message)
  throw new Error(error.message)
}

export async function fetchHelpPoints(): Promise<HelpPoint[]> {
  const { data, error } = await supabase
    .from('help_points')
    .select('*')
    .order('kind', { ascending: true })
    .order('name', { ascending: true })

  if (error) fail(error)
  return data ?? []
}

export async function fetchHelpPoint(id: string): Promise<HelpPoint> {
  const { data, error } = await supabase.from('help_points').select('*').eq('id', id).single()

  if (error) fail(error)
  return data
}

export async function createHelpPoint(input: HelpPointInsert): Promise<HelpPoint> {
  const { data, error } = await supabase.from('help_points').insert(input).select().single()

  if (error) fail(error)
  return data
}

export async function updateHelpPoint(id: string, input: HelpPointUpdate): Promise<HelpPoint> {
  const { data, error } = await supabase
    .from('help_points')
    .update(input)
    .eq('id', id)
    .select()
    .single()

  if (error) fail(error)
  return data
}

/** No media to clean up: a help point is a name, a number and a pin. */
export async function deleteHelpPoint(id: string): Promise<void> {
  const { error } = await supabase.from('help_points').delete().eq('id', id)
  if (error) fail(error)
}
