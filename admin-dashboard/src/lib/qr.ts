/**
 * QR deep links.
 *
 * These strings are what gets printed on physical signs around a 93-acre
 * campus. Once a board is printed the link is fixed, so the scheme and the
 * slug must match what the mobile app registers in app.json — changing either
 * later means reprinting every sign.
 */

export const DEEP_LINK_SCHEME = 'dsvvgps'

export type QrKind = 'building' | 'spot'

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

export function buildDeepLink(kind: QrKind, slug: string): string {
  return `${DEEP_LINK_SCHEME}://${kind}/${slug}`
}

/** Filename for a downloaded PNG — prefixed so a folder of them sorts by type. */
export function qrFileName(target: QrTarget): string {
  return `dsvv-qr-${target.kind}-${target.slug}.png`
}

/** Splits targets into pages of six, the layout of one A4 sheet. */
export function chunkIntoSheets<T>(items: T[], perSheet = 6): T[][] {
  const sheets: T[][] = []
  for (let index = 0; index < items.length; index += perSheet) {
    sheets.push(items.slice(index, index + perSheet))
  }
  return sheets
}
