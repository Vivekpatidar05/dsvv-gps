/**
 * Checks the photo checks on synthetic images: sharp against blurred, dark
 * and burnt out, and that dimming a photo does not make it read as blurred.
 * (Calibrated on real campus photos separately; see photo-quality.ts.)
 *
 *   node scripts/test-photo-quality.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const { assessPhoto, laplacianVariance, SOFT_BELOW } = await import('../src/lib/photo-quality.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

const W = 320
const H = 240

/** A scene of random-sized blocks, like edges in a photo. */
function scene(seed = 1) {
  let state = seed
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
  const grey = new Float32Array(W * H).fill(128)
  for (let n = 0; n < 120; n += 1) {
    const x0 = Math.floor(random() * W)
    const y0 = Math.floor(random() * H)
    const w = 5 + Math.floor(random() * 40)
    const h = 5 + Math.floor(random() * 40)
    const value = random() * 255
    for (let y = y0; y < Math.min(H, y0 + h); y += 1) {
      for (let x = x0; x < Math.min(W, x0 + w); x += 1) grey[y * W + x] = value
    }
  }
  return grey
}

function boxBlur(grey, radius) {
  let current = grey
  for (let pass = 0; pass < 3; pass += 1) {
    const next = new Float32Array(W * H)
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        let sum = 0
        let count = 0
        for (let dy = -radius; dy <= radius; dy += 1) {
          for (let dx = -radius; dx <= radius; dx += 1) {
            const xx = x + dx
            const yy = y + dy
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
            sum += current[yy * W + xx]
            count += 1
          }
        }
        next[y * W + x] = sum / count
      }
    }
    current = next
  }
  return current
}

function toImage(grey, transform = (v) => v) {
  const data = new Uint8ClampedArray(W * H * 4)
  for (let i = 0; i < grey.length; i += 1) {
    const value = transform(grey[i])
    data[i * 4] = value
    data[i * 4 + 1] = value
    data[i * 4 + 2] = value
    data[i * 4 + 3] = 255
  }
  return { width: W, height: H, data }
}

const sharp = scene()
const blurred = boxBlur(sharp, 2)

const sharpQuality = assessPhoto(toImage(sharp))
check(sharpQuality.warnings.length === 0, `a sharp, even scene passes (${sharpQuality.sharpness.toFixed(0)})`)
const blurredQuality = assessPhoto(toImage(blurred))
check(blurredQuality.sharpness < SOFT_BELOW, `a blurred copy reads as soft (${blurredQuality.sharpness.toFixed(1)})`)
check(blurredQuality.warnings.some((warning) => /blurred|soft/.test(warning)), 'and is warned about')

// Dimmed to a third: dark, but not "blurred".
const dim = assessPhoto(toImage(sharp, (v) => v * 0.3))
check(dim.warnings.some((warning) => /dark/.test(warning)), 'a dim photo is dark')
check(!dim.warnings.some((warning) => /blurred|soft/.test(warning)), 'but not blurred — contrast is normalised')

// Burnt out.
const blown = assessPhoto(toImage(sharp, (v) => Math.min(255, v * 2.4 + 60)))
check(blown.warnings.some((warning) => /overexposed/.test(warning)), 'a burnt-out photo is overexposed')

// A plain wall: no contrast to stretch, reads as featureless, not an error.
const wall = toImage(new Float32Array(W * H).fill(140))
check(laplacianVariance(wall) === 0, 'a flat image has no edges')
check(laplacianVariance({ width: 2, height: 2, data: new Uint8ClampedArray(16) }) === 0, 'tiny images are safe')

console.log(`all ${checks} photo quality checks passed`)
