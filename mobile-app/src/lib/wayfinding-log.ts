import { enqueue, type OutboxItem } from './outbox'
import type { JunctionOutcome } from './route-watch'

/**
 * What the navigation and Help screens tell the dashboard about where
 * visitors get lost — see migration 0007, section 4.
 *
 * A junction outcome carries the junction's own position, never the walker's.
 * A reroute carries the junction where the walker left the route, or failing
 * that the estimate. The Help screen's position is rounded to about 20 m
 * first: enough to show which corner of the campus people feel lost in, not
 * where any one of them stood.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A destination id the database will accept, or null. */
function destination(id: string | null | undefined): string | null {
  return id && UUID.test(id) ? id : null
}

function valid(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  )
}

export function logJunctions(outcomes: JunctionOutcome[], destinationId: string | null): void {
  const items: OutboxItem[] = outcomes
    .filter((outcome) => valid(outcome.latitude, outcome.longitude))
    .map((outcome) => ({
      table: 'wayfinding_events',
      row: {
        kind: 'junction',
        latitude: outcome.latitude,
        longitude: outcome.longitude,
        correct: outcome.correct,
        destination_id: destination(destinationId),
      },
    }))
  enqueue(items)
}

export function logReroute(
  point: { latitude: number; longitude: number },
  destinationId: string | null,
): void {
  if (!valid(point.latitude, point.longitude)) return
  enqueue([
    {
      table: 'wayfinding_events',
      row: {
        kind: 'reroute',
        latitude: point.latitude,
        longitude: point.longitude,
        destination_id: destination(destinationId),
      },
    },
  ])
}

/** About 22 m of latitude and 19 m of longitude at Haridwar. */
const HELP_GRID_DEGREES = 0.0002

export function roundForPrivacy(value: number): number {
  return Math.round(value / HELP_GRID_DEGREES) * HELP_GRID_DEGREES
}

export function logHelpOpened(point: { latitude: number; longitude: number }): void {
  if (!valid(point.latitude, point.longitude)) return
  enqueue([
    {
      table: 'wayfinding_events',
      row: {
        kind: 'help',
        latitude: roundForPrivacy(point.latitude),
        longitude: roundForPrivacy(point.longitude),
      },
    },
  ])
}
