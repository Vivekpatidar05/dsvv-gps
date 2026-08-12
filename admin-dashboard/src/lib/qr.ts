/**
 * QR deep links.
 *
 * These strings are what gets printed on physical signs around a 93-acre
 * campus. Once a board is printed the link is fixed, so the scheme and the
 * slug must match what the mobile app registers in app.json — changing either
 * later means reprinting every sign.
 */

export const DEEP_LINK_SCHEME = 'dsvvgps'

export type QrKind = 'building' | 'spot' | 'checkin'

/**
 * The gate board's code.
 *
 * Unlike every other QR here this one points at no database row — it is a
 * fixed instruction meaning "record an anonymous arrival". It is what fills
 * visitor_checkins, and therefore what makes "Visitors today", the peak-hours
 * chart and the visitor trend on the analytics page show anything at all.
 *
 * The mobile app applies a one-hour per-device cooldown, so a visitor scanning
 * twice is counted once.
 */
export const GATE_CHECKIN_LINK = `${DEEP_LINK_SCHEME}://checkin`

export interface QrTarget {
  id: string
  kind: QrKind
  name: string
  slug: string
  /** Category slug, for the pill on the QR Centre card. */
  category: string
  isActive: boolean
  /** The encoded string, e.g. dsvvgps://building/chaitanya-bhawan */
  deepLink: string
}

export function buildDeepLink(kind: 'building' | 'spot', slug: string): string {
  return `${DEEP_LINK_SCHEME}://${kind}/${slug}`
}

/** Filename for a downloaded PNG — prefixed so a folder of them sorts by type. */
export function qrFileName(target: QrTarget): string {
  return target.kind === 'checkin'
    ? 'dsvv-qr-main-gate-checkin.png'
    : `dsvv-qr-${target.kind}-${target.slug}.png`
}

/** The gate board, as a target the QR and print components already understand. */
export const GATE_TARGET: QrTarget = {
  id: 'gate-checkin',
  kind: 'checkin',
  name: 'Main Gate — Visitor Check-in',
  slug: 'checkin',
  category: 'checkin',
  isActive: true,
  deepLink: GATE_CHECKIN_LINK,
}

/** Splits targets into pages of six, the layout of one A4 sheet. */
export function chunkIntoSheets<T>(items: T[], perSheet = 6): T[][] {
  const sheets: T[][] = []
  for (let index = 0; index < items.length; index += perSheet) {
    sheets.push(items.slice(index, index + perSheet))
  }
  return sheets
}
