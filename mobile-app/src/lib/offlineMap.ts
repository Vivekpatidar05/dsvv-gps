import Mapbox from './mapbox'
import type { Place } from './places'

/** The old single-style pack, downloaded by earlier versions of the app. */
const LEGACY_PACK = 'dsvv-campus'

/**
 * One pack per style the map actually renders.
 *
 * This is the fix for "downloaded, but blank when offline": the previous
 * version saved tiles for Mapbox's Street style, while every map screen in
 * the app renders the Light or Dark style — so the download succeeded and
 * none of it was ever used. Offline tiles only serve the exact style they
 * were saved for, so both display styles are saved. Satellite is deliberately
 * not: its imagery is an order of magnitude heavier, and the aerial view is a
 * luxury with a connection rather than a necessity without one.
 */
const PACKS = [
  { name: 'dsvv-campus-light', styleURL: Mapbox.StyleURL.Light },
  { name: 'dsvv-campus-dark', styleURL: Mapbox.StyleURL.Dark },
] as const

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

/** No progress event for this long means the download has died, not paused. */
const STALL_MS = 90_000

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

/** True only when every style the app renders has been saved. */
export async function hasCampusPacks(): Promise<boolean> {
  try {
    const packs = await Mapbox.offlineManager.getPacks()
    const names = new Set(packs.map((pack) => pack.name))
    return PACKS.every((pack) => names.has(pack.name))
  } catch {
    return false
  }
}

/**
 * Removes the downloaded map.
 *
 * `deletePack` alone is not enough to undo a bad download. A pack carries a
 * style pack as well as its tiles, and once a style pack for the style the
 * live map renders is present but incomplete, the map draws nothing — the
 * blank map this recovers from. Deleting the packs leaves that style pack
 * behind, so the reset is the only reliable way back, and it is what this
 * button has to promise: tap it and the map works again.
 *
 * `resetDatabase` also clears the ambient tile cache, which costs a little
 * re-downloading on the next map open and nothing else.
 */
export async function deleteCampusPacks(): Promise<void> {
  for (const name of [...PACKS.map((pack) => pack.name), LEGACY_PACK]) {
    try {
      await Mapbox.offlineManager.deletePack(name)
    } catch {
      // Nothing to delete is the same outcome the caller wanted.
    }
  }

  try {
    await Mapbox.offlineManager.resetDatabase()
  } catch {
    // Older SDKs may not implement it; the deletes above still ran.
  }
}

/** One pack, wrapped as a promise that settles when it finishes or fails. */
function downloadOne(
  name: string,
  styleURL: string,
  bounds: [[number, number], [number, number]],
  onPercent: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false
    let stallTimer: ReturnType<typeof setTimeout> | null = null

    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      if (stallTimer) clearTimeout(stallTimer)
      try {
        Mapbox.offlineManager.unsubscribe(name)
      } catch {
        // Listener cleanup only; the download already settled.
      }
      if (error) reject(error)
      else resolve()
    }

    const rearmStall = () => {
      if (stallTimer) clearTimeout(stallTimer)
      stallTimer = setTimeout(
        () => finish(new Error('The download stalled — check the connection and try again.')),
        STALL_MS,
      )
    }

    rearmStall()

    // Mapbox's own state flag is the authoritative "done" signal — the
    // library unsubscribes its listeners on it. Percentage is kept as a
    // second condition because the flag's raw value differs between
    // platforms and SDK versions, and a download that has clearly finished
    // must never be left hanging on a constant we failed to match.
    const completeState = Mapbox.OfflinePackDownloadState?.Complete

    Mapbox.offlineManager
      .createPack(
        { name, styleURL, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, bounds },
        (_pack, status) => {
          rearmStall()
          const pct = status.percentage ?? 0
          onPercent(pct)
          if (pct >= 100 || (completeState !== undefined && status.state === completeState)) {
            finish()
          }
        },
        (_pack, error) => {
          finish(new Error(error?.message || 'The map download failed.'))
        },
      )
      .catch((caught: unknown) =>
        finish(caught instanceof Error ? caught : new Error('The map download failed.')),
      )
  })
}

/**
 * Downloads the campus map for offline use — both display styles, one after
 * the other, reported to the caller as a single 0–100 progress bar.
 *
 * Any existing packs are removed first: Mapbox rejects a duplicate name, and
 * re-downloading is how a visitor gets an updated basemap.
 */
export async function downloadCampusPacks(
  bounds: [[number, number], [number, number]],
  onProgress: (progress: PackProgress) => void,
): Promise<void> {
  await deleteCampusPacks()

  // The Mapbox default limit is generous, but make the ceiling explicit so a
  // future zoom-range change fails loudly here rather than part-way through.
  try {
    Mapbox.offlineManager.setTileCountLimit(6000)
  } catch {
    // Optional tuning; the download itself decides.
  }

  try {
    for (let index = 0; index < PACKS.length; index += 1) {
      const pack = PACKS[index]
      await downloadOne(pack.name, pack.styleURL, bounds, (pct) => {
        const overall = (index * 100 + pct) / PACKS.length
        onProgress({ percentage: overall, completed: false })
      })
    }
  } catch (caught) {
    /*
     * A half-downloaded pack is worse than none at all.
     *
     * These packs cover the very styles the live map draws, so an incomplete
     * one does not merely fail to help offline — it blanks the map while the
     * screen still reports the download as saved. Anything left behind by a
     * failed attempt is therefore removed before the error is reported, so a
     * failure costs the visitor nothing but the download.
     */
    await deleteCampusPacks()
    throw caught
  }

  onProgress({ percentage: 100, completed: true })
}
