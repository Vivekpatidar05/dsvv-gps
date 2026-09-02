import { env } from './env'
import { distanceMetres, type LatLng } from './geo'

export interface RouteStep {
  instruction: string
  distanceMetres: number
  /** Where the turn happens — used to advance the banner as you reach it. */
  location: [number, number]
  /** 'turn', 'arrive', 'depart'… paired with modifier to pick an arrow. */
  type: string
  /** 'left', 'right', 'straight'… */
  modifier: string
}

export interface WalkingRoute {
  /** [lng, lat] pairs, ready for a Mapbox LineLayer. */
  coordinates: [number, number][]
  distanceMetres: number
  durationSeconds: number
  steps: RouteStep[]
  /**
   * True when the routed path is far longer than walking in a straight line.
   *
   * Campus footpaths are largely absent from Mapbox's road data, so a route
   * between two buildings a few hundred metres apart can be sent out to the
   * public road and back — a kilometre and a half to cross a courtyard. When
   * that happens the app says so and offers the direct bearing instead of
   * quietly sending someone the long way round.
   */
  detoursOffCampus: boolean
}

/** Ratio of routed distance to straight-line distance that counts as a detour. */
const DETOUR_RATIO = 1.8

/**
 * How long to wait for directions before giving up.
 *
 * `fetch` has no timeout of its own, and Android's socket timeouts run into
 * minutes — so on the patchy edge of campus wifi a request can hang far past
 * the point where the walker has concluded the app is broken. Twelve seconds
 * is generous for a single request and still short enough to fail honestly.
 */
const REQUEST_TIMEOUT_MS = 12_000

interface MapboxStep {
  maneuver?: {
    instruction?: string
    location?: [number, number]
    type?: string
    modifier?: string
  }
  distance?: number
}

interface MapboxRoute {
  geometry?: { coordinates?: [number, number][] }
  distance?: number
  duration?: number
  legs?: { steps?: MapboxStep[] }[]
}

/**
 * Asks Mapbox for a walking route.
 *
 * The Directions API is included in the same free tier as the maps (100,000
 * requests a month), and works with the public token the app already carries —
 * so this replaces handing off to Google Maps without adding a service, a key
 * or a cost.
 */
export async function fetchWalkingRoute(
  from: LatLng,
  to: LatLng,
  signal?: AbortSignal,
): Promise<WalkingRoute> {
  const coords = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`
  const url =
    `https://api.mapbox.com/directions/v5/mapbox/walking/${coords}` +
    `?geometries=geojson&overview=full&steps=true&access_token=${env.mapbox.token}`

  // The caller's signal still wins; this only guarantees an upper bound.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  signal?.addEventListener('abort', () => controller.abort())

  let response: Response
  try {
    response = await fetch(url, { signal: controller.signal })
  } catch (caught) {
    throw new Error(
      signal?.aborted
        ? 'Directions were cancelled.'
        : 'Could not reach the directions service — check the connection.',
      { cause: caught },
    )
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    throw new Error(`Could not get walking directions (${response.status}).`)
  }

  const payload = (await response.json()) as { code?: string; routes?: MapboxRoute[] }

  if (payload.code !== 'Ok' || !payload.routes?.length) {
    throw new Error('No walking route was found between these two points.')
  }

  const route = payload.routes[0]
  const coordinates = route.geometry?.coordinates ?? []
  const routed = route.distance ?? 0
  const direct = distanceMetres(from, to)

  return {
    coordinates,
    distanceMetres: routed,
    durationSeconds: route.duration ?? 0,
    steps: (route.legs?.[0]?.steps ?? [])
      .map((step) => ({
        instruction: step.maneuver?.instruction ?? '',
        distanceMetres: step.distance ?? 0,
        location: step.maneuver?.location ?? [to.longitude, to.latitude],
        type: step.maneuver?.type ?? 'continue',
        modifier: step.maneuver?.modifier ?? 'straight',
      }))
      .filter((step) => step.instruction !== ''),
    detoursOffCampus: direct > 40 && routed > direct * DETOUR_RATIO,
  }
}
