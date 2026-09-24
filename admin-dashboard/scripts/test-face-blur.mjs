/**
 * Checks the face search and the blur without a browser: a stand-in
 * detector behaves like BlazeFace — it sees a face only when the face fills
 * an eighth to three quarters of the tile — and a planted false alarm fires
 * only where a real detector's does, at the edge of one tile.
 *
 * The real detector is checked on real photos in a real browser separately.
 *
 *   node scripts/test-face-blur.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const { findFaces, blurFaces, blurArea, mainTiles, suppress } = await import('../src/lib/face-blur.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

const W = 1600
const H = 1067

/** Faces in the scene: x, y, size. */
function crowd() {
  const faces = [
    { x: 200, y: 300, size: 160 }, // close up
    { x: 700, y: 420, size: 60 },
    { x: 900, y: 430, size: 45 },
  ]
  // A back row of small faces, 18 px, as in a group photo.
  for (let i = 0; i < 12; i += 1) faces.push({ x: 300 + i * 60, y: 700, size: 18 })
  return faces
}

function standIn(faces, falseAlarm = null) {
  return (tile) => {
    const found = []
    for (const face of faces) {
      const inside =
        face.x >= tile.x && face.y >= tile.y && face.x + face.size <= tile.x + tile.size && face.y + face.size <= tile.y + tile.size
      const share = face.size / tile.size
      if (inside && share >= 0.12 && share <= 0.75) {
        found.push({ x: face.x, y: face.y, w: face.size, h: face.size, score: 0.8 })
      }
    }
    // Brickwork that looks like a face only from one particular tile.
    if (falseAlarm && tile.x === falseAlarm.tile.x && tile.y === falseAlarm.tile.y && tile.size === falseAlarm.tile.size) {
      found.push({ ...falseAlarm.box, score: 0.7 })
    }
    return found
  }
}

{
  const faces = crowd()
  const main = mainTiles(W, H)
  const trap = main.find((tile) => Math.round(tile.size) === 119 && tile.x > 1000)
  const falseAlarm = { tile: trap, box: { x: trap.x + 2, y: trap.y + 2, w: 30, h: 30 } }
  let lastProgress = [0, 0]
  const result = await findFaces(W, H, standIn(faces, falseAlarm), (done, total) => {
    lastProgress = [done, total]
  })
  const hits = faces.filter((face) =>
    result.faces.some((box) => Math.abs(box.x - face.x) < 2 && Math.abs(box.y - face.y) < 2),
  )
  check(hits.length === faces.length, `all ${faces.length} faces found (${hits.length})`)
  check(result.faces.length === faces.length, `and nothing else (${result.faces.length})`)
  check(lastProgress[0] === lastProgress[1] && lastProgress[1] === result.tiles, 'progress ends at the total')
  const small = faces.filter((face) => face.size === 18)
  check(small.every((face) => result.faces.some((box) => box.x === face.x)), 'the back row is found by the finer pass')
}

{
  // Nobody in the picture: nothing found, and quickly.
  const result = await findFaces(W, H, standIn([]))
  check(result.faces.length === 0, 'an empty scene has no faces')
  check(result.tiles === mainTiles(W, H).length, 'and needs no finer pass')
}

{
  // Overlapping detections of one face collapse to one.
  const kept = suppress([
    { x: 100, y: 100, w: 50, h: 50, score: 0.9 },
    { x: 104, y: 102, w: 50, h: 50, score: 0.8 },
    { x: 110, y: 110, w: 20, h: 20, score: 0.95 },
    { x: 400, y: 100, w: 50, h: 50, score: 0.7 },
  ])
  check(kept.length === 2, `duplicates suppressed (${kept.length})`)
}

// Blurring.
{
  const width = 200
  const height = 200
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 4
      const value = (x + y) % 2 === 0 ? 255 : 0 // a fine checkerboard: all detail
      data[p] = value
      data[p + 1] = value
      data[p + 2] = value
      data[p + 3] = 255
    }
  }
  const before = data.slice()
  const face = { x: 60, y: 60, w: 70, h: 70, score: 0.9 }
  blurFaces({ width, height, data }, [face])

  const area = blurArea(face)
  const inside = []
  let changedOutside = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 4
      const d = Math.hypot((x + 0.5 - area.cx) / area.rx, (y + 0.5 - area.cy) / area.ry)
      if (d < 0.85) inside.push(data[p])
      else if (d >= 1 && data[p] !== before[p]) changedOutside += 1
    }
  }
  const mean = inside.reduce((sum, value) => sum + value, 0) / inside.length
  const spread = Math.sqrt(inside.reduce((sum, value) => sum + (value - mean) ** 2, 0) / inside.length)
  check(spread < 5, `the face's detail is gone (spread ${spread.toFixed(2)} of 127)`)
  check(Math.abs(mean - 127.5) < 5, `leaving its average tone (${mean.toFixed(1)})`)
  check(changedOutside === 0, 'nothing outside the face area changes')
}

console.log(`all ${checks} face blur checks passed`)
