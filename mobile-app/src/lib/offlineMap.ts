import Mapbox from './mapbox'
import type { Place } from './places'

export const CAMPUS_PACK = 'dsvv-campus'

/**
 * Zoom range downloaded for offline use.
 *
 * 14 is far enough out to see the whole campus and its surroundings; 17 is
 * close enough to distinguish individual buildings. Every extra zoom level
 * roughly quadruples the tile count, so going to 19 would turn a few megabytes
 * into a download nobody on campus wifi would finish.
 */
const MIN_ZOOM = 14
const MAX_ZOOM = 17

/** Padding around the campus, in degrees — roughly 500 m. */
const PADDING = 0.005

export interface PackProgress {
  percentage: number
  completed: boolean
}

/**
 * Bounding box around every published place, rather than a hardcoded rectangle.
 *
 * The download then follows the data: adding a building at the far edge of
 * campus widens the area automatically, and nobody has to remember to update
 * a constant when the campus map grows.
 */
export function campusBounds(places: Place[]): [[number, number], [number, number]] | null {
  if (places.length === 0) return null

  const lats = places.map((place) => place.latitude)
  const lngs = places.map((place) => place.longitude)

  const ne: [number, number] = [Math.max(...lngs) + PADDING, Math.max(...lats) + PADDING]
  const sw: [number, number] = [Math.min(...lngs) - PADDING, Math.min(...lats) - PADDING]

  return [ne, sw]
}

export async function getCampusPack() {
  try {
    const packs = await Mapbox.offlineManager.getPacks()
    return packs.find((pack) => pack.name === CAMPUS_PACK) ?? null
  } catch {
    return null
  }
}

export async function deleteCampusPack(): Promise<void> {
  try {
    await Mapbox.offlineManager.deletePack(CAMPUS_PACK)
  } catch {
    // Nothing to delete is the same outcome the caller wanted.
  }
}

/**
 * Downloads the campus map for offline use.
 *
 * Any existing pack is removed first: Mapbox rejects a duplicate name, and
 * re-downloading is how a visitor gets an updated basemap.
 */
export async function downloadCampusPack(
  bounds: [[number, number], [number, number]],
  onProgress: (progress: PackProgress) => void,
  onError: (message: string) => void,
): Promise<void> {
  await deleteCampusPack()

  await Mapbox.offlineManager.createPack(
    {
      name: CAMPUS_PACK,
      styleURL: Mapbox.StyleURL.Street,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      bounds,
    },
    (_pack, status) => {
      onProgress({
        percentage: status.percentage ?? 0,
        completed: (status.percentage ?? 0) >= 100,
      })
    },
    (_pack, error) => {
      onError(typeof error === 'string' ? error : 'The map download failed.')
    },
  )
}
