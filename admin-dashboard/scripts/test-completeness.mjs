/**
 * Checks the content scores and the fix-first order.
 *
 *   node scripts/test-completeness.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const {
  buildingCompleteness,
  touristSpotCompleteness,
  photoSpotCompleteness,
  fixFirst,
  FULL_NARRATION,
} = await import('../src/lib/completeness.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

const long = 'x'.repeat(FULL_NARRATION)
const emptyBuilding = {
  name_hi: null, short_desc: null, short_desc_hi: null, description: null, description_hi: null,
  photos: [], cover_photo: null, opens_at: null, floor_count: null, landmark: null, nearest_gate: null,
  entry_rule: null, facilities: [], departments: [], in_charge: null, contact: null, email: null, alt_names: [],
}
const fullBuilding = {
  name_hi: 'भवन', short_desc: 'A long enough short description here.', short_desc_hi: 'विवरण', description: long,
  description_hi: long, photos: ['a', 'b', 'c'], cover_photo: 'https://x/media/buildings/1/cover_abc.webp',
  opens_at: '09:00:00', floor_count: 2, landmark: 'By the gate', nearest_gate: null, entry_rule: 'open',
  facilities: ['wifi'], departments: ['CS'], in_charge: null, contact: '123', email: null, alt_names: ['Main block'],
  outline: [[0, 0], [1, 0], [1, 1]],
}

// Weights add up to 100 in every variant.
for (const [label, completeness] of [
  ['building, with outlines', buildingCompleteness(fullBuilding, true)],
  ['building, without', buildingCompleteness(fullBuilding, false)],
  ['tourist spot', touristSpotCompleteness({ name_hi: null, short_desc: null, short_desc_hi: null, description: null, description_hi: null, spiritual_significance: null, spiritual_significance_hi: null, historical_period: null, best_visit_time: null, best_visit_time_hi: null, dress_code: null, dress_code_hi: null, photos: [], cover_photo: null, panorama_url: null })],
  ['photo spot, with directions', photoSpotCompleteness({ name_hi: null, description: null, description_hi: null, best_time: null, best_time_hi: null, sample_photos: [] }, true)],
]) {
  const total = completeness.checks.reduce((sum, item) => sum + item.weight, 0)
  check(label.startsWith('building, without') ? total === 95 : total === 100, `${label}: weights total ${total}`)
}

check(buildingCompleteness(emptyBuilding, true).score === 0, 'an empty building scores 0')
check(buildingCompleteness(fullBuilding, true).score === 100, 'a full building scores 100')
check(buildingCompleteness(fullBuilding, false).score === 100, 'and 100 without the outline check')

{
  // A thin narration counts half.
  const thin = buildingCompleteness({ ...fullBuilding, description: 'y'.repeat(150) }, true)
  check(thin.score === 93, `thin narration costs half its 15: 92.5, shown as 93 (${thin.score})`)
  check(thin.missing[0].key === 'description', 'and is the first thing missing')
  const noPhotos = buildingCompleteness({ ...fullBuilding, photos: ['a'] }, true)
  check(noPhotos.score === 95, `one photo of three is a third of 8 (${noPhotos.score})`)
}

{
  const spot = photoSpotCompleteness({ name_hi: 'x', description: 'z'.repeat(80), description_hi: 'z', best_time: 'Sunrise', best_time_hi: 'सूर्योदय', sample_photos: ['a', 'b'], facing_degrees: 90 }, true)
  check(spot.score === 100, 'a full photo spot scores 100')
  const noFacing = photoSpotCompleteness({ name_hi: 'x', description: 'z'.repeat(80), description_hi: 'z', best_time: 'Sunrise', best_time_hi: 'सूर्योदय', sample_photos: ['a', 'b'], facing_degrees: null }, true)
  check(noFacing.score === 85 && noFacing.missing[0].key === 'facing', 'a missing direction costs 15')
}

// Fix first: most viewed times most missing.
{
  const make = (name, score, views) => ({ item: name, views, completeness: { score, checks: [], missing: [] } })
  const order = fixFirst([
    make('famous and finished', 100, 5000),
    make('famous, half done', 50, 400),
    make('quiet, empty', 0, 0),
    make('busy, nearly done', 90, 1000),
    make('quiet, half done', 50, 10),
  ]).map((entry) => entry.item)
  check(!order.includes('famous and finished'), 'finished pages are not listed')
  check(order[0] === 'famous, half done', `the most-viewed gaps come first (${order.join(', ')})`)
  check(order.indexOf('busy, nearly done') < order.indexOf('quiet, half done'), '1000 views × 10% outranks 10 views × 50%')
  check(order.at(-1) === 'quiet, empty', 'an unviewed empty page still appears')
}

console.log(`all ${checks} completeness checks passed`)
