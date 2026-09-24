/**
 * Is a photo sharp and well lit? Checked in the browser before upload.
 *
 * SHARPNESS is the variance of the Laplacian — how strongly brightness
 * changes from each pixel to its neighbours — on a copy scaled to a fixed
 * size, so every photo is judged at the same scale. A sharp photo has crisp
 * edges and a high variance; a shaken or out-of-focus one, soft edges and a
 * low one. (Pech-Pacheco et al., 2000: the standard cheap focus measure.)
 *
 * LIGHT is read from the brightness histogram: too much crushed to black is
 * a dark photo, too much burnt to white an overexposed one.
 *
 * Both only warn. A dusk photo of a lit temple is meant to be dark, and a
 * photographer may want a soft background; the person uploading decides.
 *
 * Pure, and checked by scripts/test-photo-quality.mjs.
 */

export interface PixelImage {
  width: number
  height: number
  /** RGBA, as canvas ImageData holds it. */
  data: Uint8ClampedArray | Uint8Array
}

/** Photos are judged at this size on the longest side. */
export const JUDGE_LONG_EDGE = 640

/** Below this Laplacian variance a photo looks soft on a phone. Calibrated on campus photos. */
export const SOFT_BELOW = 80
/** …and below this, clearly blurred. */
export const BLURRED_BELOW = 20

/** More than this share of pixels near black: a dark photo. */
export const DARK_SHARE = 0.45
/** More than this share of pixels near white: an overexposed one. */
export const BLOWN_SHARE = 0.4

export interface PhotoQuality {
  sharpness: number
  /** Mean brightness 0–255. */
  brightness: number
  darkShare: number
  blownShare: number
  warnings: string[]
}

function luminance(image: PixelImage): Float32Array {
  const { width, height, data } = image
  const out = new Float32Array(width * height)
  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) {
    // Rec. 601 luma, as most focus-measure work uses.
    out[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
  }
  return out
}

/**
 * Brightness stretched so the 2nd to 98th percentiles span 0–255.
 *
 * The Laplacian's variance grows with the square of contrast, so without
 * this a dark or hazy photo would read as blurred when it is merely dim —
 * the first calibration flagged every darkened test photo as soft.
 */
function stretched(grey: Float32Array): Float32Array {
  const histogram = new Uint32Array(256)
  for (const value of grey) histogram[Math.min(255, Math.max(0, Math.round(value)))] += 1
  const lowCount = grey.length * 0.02
  const highCount = grey.length * 0.98
  let low = 0
  let high = 255
  let running = 0
  for (let level = 0; level < 256; level += 1) {
    running += histogram[level]
    if (running <= lowCount) low = level
    if (running < highCount) high = level + 1
  }
  const range = high - low
  // A photo with almost no contrast at all (fog, a blank wall) is left as it is.
  if (range < 10) return grey
  const out = new Float32Array(grey.length)
  const scale = 255 / range
  for (let i = 0; i < grey.length; i += 1) out[i] = Math.min(255, Math.max(0, (grey[i] - low) * scale))
  return out
}

/** Variance of the 4-neighbour Laplacian over the image's interior, contrast stretched. */
export function laplacianVariance(image: PixelImage): number {
  const { width, height } = image
  if (width < 3 || height < 3) return 0
  const grey = stretched(luminance(image))
  let sum = 0
  let sumSquares = 0
  let count = 0
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x
      const value = grey[i - 1] + grey[i + 1] + grey[i - width] + grey[i + width] - 4 * grey[i]
      sum += value
      sumSquares += value * value
      count += 1
    }
  }
  const mean = sum / count
  return sumSquares / count - mean * mean
}

export function assessPhoto(image: PixelImage): PhotoQuality {
  const grey = luminance(image)
  let total = 0
  let dark = 0
  let blown = 0
  for (const value of grey) {
    total += value
    if (value < 25) dark += 1
    if (value > 245) blown += 1
  }
  const pixels = Math.max(1, grey.length)
  const sharpness = laplacianVariance(image)
  const brightness = total / pixels
  const darkShare = dark / pixels
  const blownShare = blown / pixels

  const warnings: string[] = []
  if (sharpness < BLURRED_BELOW) {
    warnings.push('It looks blurred — the camera may have moved, or focused on the wrong thing.')
  } else if (sharpness < SOFT_BELOW) {
    warnings.push('It looks a little soft. A sharper shot would look better on a phone.')
  }
  if (darkShare > DARK_SHARE || brightness < 55) {
    warnings.push('It is dark — much of it is close to black.')
  } else if (blownShare > BLOWN_SHARE || brightness > 215) {
    warnings.push('It is overexposed — much of it is burnt to white.')
  }
  return { sharpness, brightness, darkShare, blownShare, warnings }
}
