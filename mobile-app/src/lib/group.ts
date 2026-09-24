import { distanceMetres, type LatLng } from './geo'
import type { CampusGraph } from './campus-graph'
import { walkingMetresMatrix } from './walking'

/**
 * Group mode's decisions, apart from the network: the group code, which
 * members to show, and where a separated group should meet.
 *
 * THE CODE is eight characters from an alphabet without the ones people
 * misread — no 0 and O, no 1 and I — so it survives being read aloud across a
 * courtyard. 32⁸ is about a trillion codes, and Supabase does not list
 * channels, so a group can only be joined by someone given its code.
 *
 * THE MEETING POINT is the named place that makes the longest walk anyone in
 * the group has to do as short as possible — not the middle of a straight
 * line between them, which can be behind a wall or across a lawn, and not the
 * place with the least walking in total, which can leave one person walking
 * much further than everyone else while they wait. In graph terms it is the
 * 1-centre of the members among the candidate places, with walking distances
 * along the campus paths (step-free if any member needs it). Ties go to the
 * least walking in total.
 *
 * Pure, checked by scripts/test-group.mjs.
 */

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 8

export function newGroupCode(random: () => number = Math.random): string {
  let code = ''
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length) % CODE_ALPHABET.length]
  }
  return code
}

/** ABCD-EFGH, for reading aloud and on screen. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

/**
 * A typed or scanned code, tidied: upper case, spaces and hyphens removed,
 * and the `dsvvgps://group/` prefix of a scanned QR taken off. Null when what
 * is left is not a possible code.
 */
export function normaliseCode(input: string): string | null {
  let text = input.trim()
  const link = /^dsvvgps:\/\/group\/(.+)$/i.exec(text)
  if (link) text = link[1]
  const code = text.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== CODE_LENGTH) return null
  for (const character of code) {
    if (!CODE_ALPHABET.includes(character)) return null
  }
  return code
}

/** The Realtime channel a group meets on. */
export function channelName(code: string): string {
  return `dsvv-group-${code}`
}

/** The link printed in a group's QR code. */
export function groupLink(code: string): string {
  return `dsvvgps://group/${code}`
}

export interface Member {
  id: string
  name: string
  latitude: number
  longitude: number
  /** Metres, as the phone reported it. */
  accuracy: number | null
  stepFree: boolean
  /** When this position was taken, ms since epoch. */
  at: number
}

/** A position older than this is shown greyed; older than LOST, not at all. */
export const STALE_MS = 3 * 60_000
export const LOST_MS = 30 * 60_000

export function isStale(member: Member, now: number): boolean {
  return now - member.at > STALE_MS
}

/** Members worth showing, most recently heard from first. */
export function visibleMembers(members: Member[], now: number): Member[] {
  return members
    .filter((member) => now - member.at <= LOST_MS && Number.isFinite(member.latitude))
    .sort((a, b) => b.at - a.at)
}

export interface MeetingCandidate {
  id: string
  name: string
  latitude: number
  longitude: number
}

export interface MeetingPoint {
  place: MeetingCandidate
  /** The longest walk anyone has to it, in metres. */
  longestMetres: number
  /** Everyone's walk, by member id. */
  walks: { id: string; metres: number }[]
}

export function chooseMeetingPoint(
  graph: CampusGraph | null,
  members: Member[],
  candidates: MeetingCandidate[],
): MeetingPoint | null {
  if (members.length === 0 || candidates.length === 0) return null
  const requireAccessible = members.some((member) => member.stepFree)
  const origins: LatLng[] = members.map((member) => ({
    latitude: member.latitude,
    longitude: member.longitude,
  }))
  const matrix = walkingMetresMatrix(graph, origins, candidates, { requireAccessible })

  let best: MeetingPoint | null = null
  let bestTotal = Infinity
  candidates.forEach((place, column) => {
    let longest = 0
    let total = 0
    for (let row = 0; row < members.length; row += 1) {
      const metres = matrix[row][column]
      longest = Math.max(longest, metres)
      total += metres
    }
    if (
      !best ||
      longest < best.longestMetres - 1e-6 ||
      (Math.abs(longest - best.longestMetres) <= 1e-6 && total < bestTotal)
    ) {
      best = {
        place,
        longestMetres: longest,
        walks: members.map((member, row) => ({ id: member.id, metres: matrix[row][column] })),
      }
      bestTotal = total
    }
  })
  return best
}

/** Straight-line distance beyond which a member counts as separated. */
export const APART_METRES = 300
/** And back within which they count as together again — so it does not flap. */
export const TOGETHER_METRES = 250

/**
 * Members who have drifted away from `me`, with hysteresis: someone already
 * reported apart stays apart until they are back within TOGETHER_METRES.
 */
export function separatedFrom(
  me: LatLng,
  others: Member[],
  alreadyApart: ReadonlySet<string>,
): Set<string> {
  const apart = new Set<string>()
  for (const member of others) {
    const metres = distanceMetres(me, member)
    const limit = alreadyApart.has(member.id) ? TOGETHER_METRES : APART_METRES
    if (metres > limit) apart.add(member.id)
  }
  return apart
}
