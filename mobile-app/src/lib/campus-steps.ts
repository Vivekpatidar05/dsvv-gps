import type { RouteStep } from './directions'
import { distanceMetres, shortestRotation } from './geo'
import type { Position } from './route-progress'

/** Below this the path is effectively straight and no instruction is given. */
const STRAIGHT_DEGREES = 25
const SLIGHT_DEGREES = 55
const SHARP_DEGREES = 125

/**
 * A turn shorter than this is not worth an instruction of its own.
 *
 * Traced paths contain small kinks from clicking along a curve. Announcing
 * each one would produce "turn right, turn left, turn right" over ten metres,
 * which is worse than saying nothing.
 */
const MIN_LEG_METRES = 12

function bearingBetween(from: Position, to: Position): number {
  const φ1 = (from[1] * Math.PI) / 180
  const φ2 = (to[1] * Math.PI) / 180
  const Δλ = ((to[0] - from[0]) * Math.PI) / 180

  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)

  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

function legMetres(from: Position, to: Position): number {
  return distanceMetres(
    { latitude: from[1], longitude: from[0] },
    { latitude: to[1], longitude: to[0] },
  )
}

function describe(turn: number): { modifier: string; wording: string } {
  const magnitude = Math.abs(turn)
  const side = turn > 0 ? 'right' : 'left'

  if (magnitude >= SHARP_DEGREES) {
    return { modifier: `sharp ${side}`, wording: `Turn sharp ${side}` }
  }
  if (magnitude >= SLIGHT_DEGREES) {
    return { modifier: side, wording: `Turn ${side}` }
  }
  return { modifier: `slight ${side}`, wording: `Bear ${side}` }
}

/**
 * Turns a routed polyline into walking instructions.
 *
 * The campus graph knows every bend in a path but had no way to say so, which
 * left our own network giving one instruction — "follow the campus path" —
 * while the road fallback gave a dozen. This reads the geometry the same way a
 * routing service does: compare the bearing into a vertex with the bearing out
 * of it, and call the difference a turn.
 *
 * Bends under 25 degrees are treated as walking straight, and legs shorter
 * than a few paces are folded into the next one, so a hand-traced curve does
 * not become a stream of instructions.
 */
export function buildCampusSteps(line: Position[], destination: string): RouteStep[] {
  if (line.length < 2) return []

  const steps: RouteStep[] = []
  let legStart = 0

  for (let index = 1; index < line.length - 1; index += 1) {
    const incoming = bearingBetween(line[index - 1], line[index])
    const outgoing = bearingBetween(line[index], line[index + 1])
    const turn = shortestRotation(incoming, outgoing)

    if (Math.abs(turn) < STRAIGHT_DEGREES) continue

    const metres = legMetres(line[legStart], line[index])
    if (metres < MIN_LEG_METRES) continue

    const { modifier, wording } = describe(turn)
    steps.push({
      instruction:
        steps.length === 0
          ? `Head along the path, then ${wording.toLowerCase()}`
          : wording,
      distanceMetres: metres,
      location: line[index],
      type: 'turn',
      modifier,
    })
    legStart = index
  }

  const finalLeg = legMetres(line[legStart], line[line.length - 1])
  steps.push({
    instruction: `Arrive at ${destination}`,
    distanceMetres: finalLeg,
    location: line[line.length - 1],
    type: 'arrive',
    modifier: 'straight',
  })

  // A perfectly straight walk produces only the arrival, which reads oddly as
  // the sole instruction — give it an opening line.
  if (steps.length === 1) {
    steps.unshift({
      instruction: `Follow the path towards ${destination}`,
      distanceMetres: legMetres(line[0], line[line.length - 1]),
      location: line[0],
      type: 'depart',
      modifier: 'straight',
    })
  }

  return steps
}
