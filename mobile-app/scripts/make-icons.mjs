/**
 * Regenerates every launcher asset from the design system.
 *
 *   node scripts/make-icons.mjs
 *
 * The mark is the navigation chevron — the same arrow that leads a visitor
 * along a route inside the app — over the Aurora mesh from src/lib/theme.ts
 * (the base gradient and four bloom hues of MESH.light). One drawing produces
 * every size, so the icon can never drift out of step with the app it opens.
 *
 * Android's adaptive icon wants the artwork split: the mesh as a full-bleed
 * background layer, the chevron alone as a foreground layer sized for the 66%
 * safe zone (launchers mask and move the layers independently), plus a flat
 * white monochrome layer for themed icons. iOS and the stores use the flat
 * composite. The splash icon is the chevron alone, tinted white, over the
 * brand-deep splash colour set in app.json.
 */
import { mkdir } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'images')

/** MESH.light in src/lib/theme.ts — keep these in step by hand. */
const BASE = ['#5B3FE8', '#2B1B72']
const BLOOMS = ['#7C5CFF', '#FF4D9D', '#FFB020', '#37D2F0']

/** The SmoothPuck chevron, in its native 24-unit box. */
const CHEVRON = 'M12 3 L20.5 21 L12 16.4 L3.5 21 Z'

function aurora(size) {
  return `
    <defs>
      <linearGradient id="base" x1="0" y1="0" x2="0.6" y2="1">
        <stop offset="0" stop-color="${BASE[0]}"/>
        <stop offset="1" stop-color="${BASE[1]}"/>
      </linearGradient>
      ${BLOOMS.map(
        (colour, index) => `
      <radialGradient id="bloom${index}" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="${colour}" stop-opacity="1"/>
        <stop offset="0.55" stop-color="${colour}" stop-opacity="0.45"/>
        <stop offset="1" stop-color="${colour}" stop-opacity="0"/>
      </radialGradient>`,
      ).join('')}
    </defs>
    <rect width="${size}" height="${size}" fill="url(#base)"/>
    <ellipse cx="${0.08 * size}" cy="${0.04 * size}" rx="${0.78 * size}" ry="${0.92 * size}" fill="url(#bloom0)" opacity="0.95"/>
    <ellipse cx="${0.96 * size}" cy="0" rx="${0.66 * size}" ry="${0.78 * size}" fill="url(#bloom1)" opacity="0.85"/>
    <ellipse cx="${0.74 * size}" cy="${1.02 * size}" rx="${0.72 * size}" ry="${0.72 * size}" fill="url(#bloom2)" opacity="0.8"/>
    <ellipse cx="${0.16 * size}" cy="${1.06 * size}" rx="${0.6 * size}" ry="${0.62 * size}" fill="url(#bloom3)" opacity="0.6"/>
  `
}

/**
 * The chevron centred on `size`, scaled by `scale` (canvas units per chevron
 * unit). A translucent indigo copy sits offset beneath as a shadow — an SVG
 * filter would be neater but librsvg support is patchy, and two paths render
 * identically everywhere.
 */
function chevron(size, scale, colour = '#FFFFFF', withShadow = true) {
  const place = (dx, dy, fill, opacity = 1) =>
    `<g transform="translate(${size / 2 + dx} ${size / 2 + dy}) scale(${scale}) translate(-12 -12.2)">
       <path d="${CHEVRON}" fill="${fill}" opacity="${opacity}" stroke="${fill}" stroke-width="1.4" stroke-linejoin="round"/>
     </g>`
  return (
    (withShadow ? place(0, scale * 0.55, '#1A1145', 0.35) : '') + place(0, 0, colour)
  )
}

const svg = (size, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`

const write = (markup, file) =>
  sharp(Buffer.from(markup)).png().toFile(path.join(OUT, file))

await mkdir(OUT, { recursive: true })

// The flat composite: mesh plus chevron in one square.
const composite = svg(1024, aurora(1024) + chevron(1024, 26))
await write(composite, 'icon.png')

// Adaptive layers.
await write(svg(1024, aurora(1024)), 'android-icon-background.png')
await write(svg(1024, chevron(1024, 19)), 'android-icon-foreground.png')
await write(
  svg(1024, chevron(1024, 19, '#FFFFFF', false)),
  'android-icon-monochrome.png',
)

// Splash: the chevron alone; app.json paints the ground brand-deep.
await write(svg(512, chevron(512, 11, '#FFFFFF', false)), 'splash-icon.png')

// Favicon for the web build.
await sharp(Buffer.from(composite)).resize(48, 48).png().toFile(path.join(OUT, 'favicon.png'))

console.log('Launcher assets regenerated in', OUT)
