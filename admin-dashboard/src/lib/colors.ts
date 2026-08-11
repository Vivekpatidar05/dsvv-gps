/**
 * Resolves `var(--color-teal)` to the hex value the browser computed.
 *
 * The design tokens live in one place — index.css — and most consumers can use
 * them as-is, because CSS and SVG both understand var(). Mapbox GL is the
 * exception: it bakes a marker's colour into a generated SVG at construction
 * time and needs a literal value. Reading it back from the document keeps
 * index.css the single source of truth instead of copying hex codes around.
 */
export function resolveCssColor(value: string): string {
  const match = /^var\((--[\w-]+)\)$/.exec(value.trim())
  if (!match) return value

  const resolved = getComputedStyle(document.documentElement)
    .getPropertyValue(match[1])
    .trim()

  return resolved || value
}
