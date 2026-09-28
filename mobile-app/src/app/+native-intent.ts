import { parseScannedCode } from '@/lib/deeplink'

/**
 * Links that open the app from outside, rewritten before Expo Router reads
 * them.
 *
 * A group's QR code holds dsvvgps://group/CODE. Scanned in the app's own
 * Scan tab it opens the group screen with the code filled in; scanned with
 * the phone's camera, which is what most people reach for, Android hands the
 * app the link itself, and Expo Router would look for a screen at
 * /group/CODE — there is none, so the visitor met "page not found". The path
 * recorder's code has the same problem: its screen is /record-path.
 *
 * Building, spot and check-in links already match their screens and pass
 * through untouched, as does anything this does not recognise.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const target = parseScannedCode(path)
    if (target?.kind === 'group') return `/group?code=${target.code}`
    if (target?.kind === 'record') return '/record-path'
  } catch {
    // A malformed link is left for the router to reject as it always has.
  }
  return path
}
