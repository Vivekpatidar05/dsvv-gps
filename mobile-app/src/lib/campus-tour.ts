import * as WebBrowser from 'expo-web-browser'
import { env } from './env'
import type { Language } from './i18n'

/**
 * The university's own 360° virtual tour, opened in an in-app browser.
 *
 * It is not rebuilt inside the app, and that is a decision rather than a
 * shortcut. The tour at 360view.dsvv.ac.in is a 3DVista export of 112
 * panoramas covering the whole campus — drone aerials, hostel rooms,
 * laboratories, the temple precinct — with its own hotspot navigation between
 * scenes and named links to 84 locations. It belongs to the university and
 * whoever maintains it can republish it. Copying it in here would fork it at
 * today's version and leave this app maintaining a second copy of something it
 * does not own.
 *
 * WHAT THIS CANNOT DO
 *   The player accepts only `cardboard_version`, `vr_mode`, `sts`, `sensor`,
 *   `redirect-when-hidden`, `language` and `backURL`. There is no parameter for
 *   a starting scene, so this opens the tour at its entrance and never at a
 *   particular building. A place that needs its own 360° view inside the app
 *   uses `panorama_url` and the native viewer instead — which also works
 *   offline, as this does not.
 */

/** False when no tour URL is configured, in which case nothing is shown. */
export const hasCampusTour = env.campus.tourUrl !== ''

/**
 * The tour ships en, hi, sa, fr, de and es locales. The app offers two of
 * those, and both exist on the tour, so the visitor's choice carries across
 * rather than dropping them into English.
 */
function tourUrl(language: Language): string {
  const separator = env.campus.tourUrl.includes('?') ? '&' : '?'
  return `${env.campus.tourUrl}${separator}language=${language}`
}

/**
 * Opens the tour in an in-app browser tab tinted to match the app.
 *
 * Never rejects: it is wired straight to a tile's onPress, where a rejection is
 * an unhandled promise and the tap simply appears to do nothing. A failure to
 * open is reported by the caller instead.
 */
export async function openCampusTour(
  language: Language,
  colors: { toolbar: string; controls: string },
): Promise<boolean> {
  if (!hasCampusTour) return false

  try {
    await WebBrowser.openBrowserAsync(tourUrl(language), {
      toolbarColor: colors.toolbar,
      controlsColor: colors.controls,
      // The tour is a full-screen canvas that captures drag; a collapsing bar
      // would fight the user every time they look around.
      enableBarCollapsing: false,
      showTitle: true,
    })
    return true
  } catch {
    return false
  }
}
