/**
 * The dashboard's sun calculations are a copy of the mobile app's, so the
 * photo spot form previews the same best light a visitor's phone shows.
 * This checks the copy has not drifted: both give the same answers.
 *
 *   node scripts/test-sun.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const dashboard = await import('../src/lib/sun.ts')
const app = await import('../../mobile-app/src/lib/sun.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

// DSVV, Haridwar.
const LAT = 29.9986
const LNG = 78.1932

let seed = 7
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}

for (let n = 0; n < 500; n += 1) {
  const when = new Date(Date.UTC(2024, 0, 1) + random() * 6 * 365 * 86_400_000)
  const a = dashboard.sunPosition(when, LAT, LNG)
  const b = app.sunPosition(when, LAT, LNG)
  check(a.azimuth === b.azimuth && a.elevation === b.elevation, `same sun at ${when.toISOString()}`)
}

for (const facing of [null, 0, 45, 90, 180, 270, 315]) {
  const day = new Date(2026, 5, 21)
  const a = dashboard.photoLight(day, LAT, LNG, facing)
  const b = app.photoLight(day, LAT, LNG, facing)
  check(JSON.stringify(a) === JSON.stringify(b), `same best light facing ${facing}`)
}

// And it is the sun: on the June solstice at DSVV it climbs to about 83.5°.
const noon = dashboard.windowsWhere(new Date(2026, 5, 21), LAT, LNG, (sun) => sun.elevation > 83)
check(noon.length === 1, 'the solstice sun passes 83° once, around midday')

console.log(`all ${checks} sun checks passed`)
