/**
 * Turns a building name into the slug used in its QR deep link
 * (dsvvgps://building/chaitanya-bhawan).
 *
 * NFD + stripping combining marks folds accented characters to ASCII. Devanagari
 * has no ASCII equivalent, so a name typed in Hindi reduces to nothing — the
 * form keeps the previous slug in that case rather than producing an empty one,
 * and the admin can type a slug by hand.
 */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

/** Slugs go in URLs and QR codes, so the accepted shape is deliberately narrow. */
export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
}
