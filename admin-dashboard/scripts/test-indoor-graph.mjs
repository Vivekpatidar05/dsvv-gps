/**
 * The indoor map editor checks maps with a copy of the mobile app's indoor
 * routing. This checks the copy still routes exactly as the app does, that
 * the map check finds what stops a route, and that floor plan placement
 * round-trips.
 *
 *   node scripts/test-indoor-graph.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const dashboard = await import('../src/lib/indoor-graph.ts')
const app = await import('../../mobile-app/src/lib/indoor.ts')
const { checkIndoorMap, floorName } = await import('../src/lib/indoor-check.ts')
const placement = await import('../src/lib/plan-placement.ts')
const geo = await import('../src/lib/geo.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

let seed = 11
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}

const frame = geo.makeFrame([78.19317, 29.99862])
const at = (x, y) => frame.toLngLat({ x, y })
const KINDS = ['room', 'office', 'lab', 'classroom', 'hall', 'library', 'toilet', 'water', 'entrance', 'stairs', 'lift', 'ramp']

function randomBuilding(id) {
  const floors = 1 + Math.floor(random() * 3)
  const corridors = []
  const places = []
  for (let floor = 0; floor < floors; floor += 1) {
    // A spine and a few branches, sometimes a gap on purpose.
    const y = random() * 10
    corridors.push({ id: `${id}-c${floor}`, buildingId: id, floor, points: [at(0, y), at(30, y), at(60, y)], isAccessible: random() > 0.2 })
    for (let branch = 0; branch < 2; branch += 1) {
      const x = 10 + random() * 40
      const gap = random() > 0.8 ? 3 : 0
      corridors.push({ id: `${id}-b${floor}-${branch}`, buildingId: id, floor, points: [at(x, y + gap), at(x, y + 12 + random() * 10)], isAccessible: random() > 0.2 })
    }
    for (let n = 0; n < 5; n += 1) {
      const kind = KINDS[Math.floor(random() * KINDS.length)]
      const connector = kind === 'stairs' || kind === 'lift' || kind === 'ramp'
      places.push({
        id: `${id}-p${floor}-${n}`,
        buildingId: id,
        kind,
        name: `Place ${n}`,
        nameHi: null,
        floor,
        topFloor: connector ? Math.min(floors - 1, floor + 1 + Math.floor(random() * 2)) : null,
        latitude: at(random() * 60, y + (random() - 0.5) * 40)[1],
        longitude: at(random() * 60, 0)[0],
        isAccessible: random() > 0.3,
      })
    }
  }
  places.push({ id: `${id}-door`, buildingId: id, kind: 'entrance', name: null, nameHi: null, floor: 0, topFloor: null, latitude: at(0, 0)[1], longitude: at(0, 0)[0], isAccessible: true })
  return { buildingId: id, plans: [], corridors, places }
}

// The copy routes as the app does.
for (let n = 0; n < 60; n += 1) {
  const indoor = randomBuilding(`b${n}`)
  const ours = dashboard.buildIndoorGraph(indoor)
  const theirs = app.buildIndoorGraph(indoor)
  check(ours.nodes.length === theirs.nodes.length, `same graph size for building ${n}`)
  for (const place of indoor.places) {
    for (const accessible of [false, true]) {
      const a = dashboard.entranceDistances(ours, indoor, place.id, accessible)
      const b = app.entranceDistances(theirs, indoor, place.id, accessible)
      check(JSON.stringify(a) === JSON.stringify(b), `same entrances to ${place.id} (step-free ${accessible})`)
    }
    const a = dashboard.findIndoorRoute(ours, `b${n}-door`, place.id)
    const b = app.findIndoorRoute(theirs, `b${n}-door`, place.id)
    check(JSON.stringify(a) === JSON.stringify(b), `same route to ${place.id}`)
  }
}

// The map check.
{
  const corridor = (id, floor, points, isAccessible = true) => ({ id, buildingId: 'x', floor, points: points.map(([x, y]) => at(x, y)), isAccessible })
  const place = (id, kind, floor, x, y, extra = {}) => ({
    id, buildingId: 'x', kind, name: extra.name ?? (kind === 'entrance' ? null : id), nameHi: null, floor,
    topFloor: extra.topFloor ?? null, latitude: at(x, y)[1], longitude: at(x, y)[0], isAccessible: extra.isAccessible ?? true,
  })
  const good = {
    buildingId: 'x',
    plans: [],
    corridors: [corridor('g', 0, [[0, 0], [40, 0]]), corridor('f', 1, [[0, 0], [40, 0]])],
    places: [
      place('door', 'entrance', 0, 0, 2),
      place('stairs', 'stairs', 0, 20, 2, { topFloor: 1 }),
      place('lift', 'lift', 0, 30, 2, { topFloor: 1 }),
      place('Room 104', 'room', 1, 38, 3),
    ],
  }
  const ok = checkIndoorMap(good)
  check(ok.issues.length === 0, `a joined-up two-floor map has no issues (${ok.issues.map((i) => i.message).join(' | ')})`)
  check(ok.reachable === 1 && ok.destinations === 1, 'and its room is reachable')

  const noLift = { ...good, places: good.places.filter((p) => p.id !== 'lift') }
  const stepFree = checkIndoorMap(noLift)
  check(stepFree.issues.some((i) => i.level === 'note' && /step-free way to Room 104/.test(i.message)), 'stairs alone: no step-free way')

  const island = { ...good, places: [...good.places, place('Room 205', 'room', 2, 5, 5)] }
  const cut = checkIndoorMap(island)
  check(cut.issues.some((i) => /Room 205 is more than 25 m/.test(i.message)), 'a room with no corridor on its floor is reported')
  check(cut.issues.some((i) => /Room 205 cannot be reached/.test(i.message)), 'and as unreachable')

  const oneFloorStairs = { ...good, places: good.places.map((p) => (p.id === 'stairs' ? { ...p, topFloor: null } : p)) }
  check(checkIndoorMap(oneFloorStairs).issues.some((i) => /serves only one floor/.test(i.message)), 'stairs with no top floor are reported')

  const noDoor = { ...good, places: good.places.filter((p) => p.kind !== 'entrance') }
  check(checkIndoorMap(noDoor).issues.some((i) => /No entrance/.test(i.message)), 'a map with no entrance is reported')

  const unplaced = { ...good, plans: [{ id: 'p', buildingId: 'x', floor: 1, imageUrl: 'x', corners: [] }] }
  check(checkIndoorMap(unplaced).issues.some((i) => /not been placed/.test(i.message)), 'an unplaced plan is noted')
}

check(floorName(0) === 'Ground floor' && floorName(1) === '1st floor' && floorName(2) === '2nd floor', 'floor names')
check(floorName(3) === '3rd floor' && floorName(11) === '11th floor' && floorName(22) === '22nd floor', 'more floor names')
check(floorName(-1) === 'Basement' && floorName(-2) === 'Basement 2', 'basements')

// Floor plan placement.
{
  const p = { centre: at(10, 20), width: 36, aspect: 0.6, rotation: 27 }
  const corners = placement.cornersOf(p)
  const back = placement.placementFromCorners(corners)
  check(Math.abs(back.width - 36) < 1e-6 && Math.abs(back.aspect - 0.6) < 1e-6, 'size round-trips')
  check(Math.abs(back.rotation - 27) < 1e-6, `rotation round-trips (${back.rotation})`)
  check(geo.haversineMetres(back.centre, p.centre) < 1e-6, 'centre round-trips')
  const topEdge = geo.haversineMetres(corners[0], corners[1])
  check(Math.abs(topEdge - 36) < 0.01, 'the top edge is the width')

  const same = placement.withTopRightAt(p, corners[1])
  check(Math.abs(same.width - 36) < 1e-6 && Math.abs(same.rotation - 27) < 1e-6, 'dragging the handle onto itself changes nothing')

  // Drag the top-right handle a quarter turn clockwise about the middle, twice as far out.
  const f = geo.makeFrame(p.centre)
  const v = f.toLocal(corners[1])
  const handle = f.toLngLat({ x: 2 * v.y, y: -2 * v.x })
  const turned = placement.withTopRightAt(p, handle)
  check(Math.abs(turned.width - 72) < 1e-6, `twice as far out, twice as wide (${turned.width})`)
  check(Math.abs(((turned.rotation - 117 + 540) % 360) - 180) < 1e-6, `a quarter turn on (${turned.rotation})`)
  check(turned.aspect === 0.6, 'proportions kept')

  const start = placement.startingPlacement(at(0, 0), 0.5, [at(-15, -5), at(15, -5), at(15, 5), at(-15, 5)])
  check(Math.abs(start.width - 30) < 1e-6 && start.rotation === 0, 'a new plan starts as wide as the outline')
}

console.log(`all ${checks} indoor checks passed`)
