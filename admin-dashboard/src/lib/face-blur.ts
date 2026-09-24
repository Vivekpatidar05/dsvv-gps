/**
 * Finding people's faces in a photo, and blurring them, before it is saved.
 *
 * THE DETECTOR is Google's BlazeFace (via MediaPipe, wired up in
 * face-detector.ts). It looks at a 128 × 128 picture and finds faces that
 * fill roughly an eighth to three quarters of it — made for selfies, not for
 * a building with twenty people walking past. So the photo is looked at in
 * tiles: the whole of it, then overlapping tiles a third the size, then a
 * ninth, so a face of any size fills a good part of some tile.
 *
 * Every candidate then gets a SECOND LOOK: a fresh tile centred on it, three
 * times its size, where a real face sits right in the detector's sweet spot.
 * A patch of brickwork that looked face-like at the edge of one tile rarely
 * does twice. On test photos this kept every clear face and dropped every
 * false one on a building with nobody in it.
 *
 * Crowds get a FINER PASS: small faces found come in groups, so the area
 * around them is searched again with smaller tiles, which finds the faces
 * in the back rows.
 *
 * Nothing is perfect: a face turned away, or smaller than about 12 pixels,
 * can be missed. So the person uploading sees every box, and can add, move
 * or remove them before anything is saved.
 *
 * Pure: the detector is passed in, so scripts/test-face-blur.mjs can check
 * the search with a stand-in.
 */

export interface Box {
  x: number
  y: number
  w: number
  h: number
  score: number
}

export interface Tile {
  x: number
  y: number
  size: number
}

/** Runs the detector on one square tile; boxes come back in image pixels. */
export type TileDetector = (tile: Tile) => Box[] | Promise<Box[]>

/** Smallest tile of the main search, pixels. */
const MIN_TILE = 100
/** Each size of tile is this much smaller than the last. */
const TILE_RATIO = 3
/** Tile size for the finer pass around small faces. */
const FINE_TILE = 80
/** A face narrower than this sends the finer pass looking nearby. */
const SMALL_FACE = 40
/** How far around small faces the finer pass looks. */
const FINE_MARGIN = 80
/** Detections weaker than this are not even candidates. */
const CANDIDATE_SCORE = 0.5
/** Kept without a second look when the detector is this sure. */
const SURE_SCORE = 0.9

function overlap(a: Box, b: Box): { iou: number; iom: number } {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const intersection = ix * iy
  const areaA = a.w * a.h
  const areaB = b.w * b.h
  return {
    iou: intersection / Math.max(1e-9, areaA + areaB - intersection),
    iom: intersection / Math.max(1e-9, Math.min(areaA, areaB)),
  }
}

/** Keeps the strongest of any boxes that are the same face. */
export function suppress(boxes: Box[]): Box[] {
  const sorted = [...boxes].sort((a, b) => b.score - a.score)
  const kept: Box[] = []
  for (const box of sorted) {
    if (kept.every((other) => {
      const { iou, iom } = overlap(box, other)
      return iou <= 0.3 && iom <= 0.6
    })) {
      kept.push(box)
    }
  }
  return kept
}

/** Square tiles of `size`, half overlapping, covering `area` of a width × height image. */
export function tilesOver(
  width: number,
  height: number,
  size: number,
  area: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: width, h: height },
): Tile[] {
  const tiles: Tile[] = []
  const stride = size / 2
  const x1 = Math.min(width, area.x + area.w)
  const y1 = Math.min(height, area.y + area.h)
  for (let y = Math.max(0, area.y); ; y += stride) {
    const top = Math.max(0, Math.min(y, y1 - size))
    for (let x = Math.max(0, area.x); ; x += stride) {
      const left = Math.max(0, Math.min(x, x1 - size))
      tiles.push({ x: left, y: top, size })
      if (left + size >= x1) break
    }
    if (top + size >= y1) break
  }
  return tiles
}

/** The main search's tiles: whole image, a third, a ninth, … down to MIN_TILE. */
export function mainTiles(width: number, height: number): Tile[] {
  const side = Math.min(width, height)
  const tiles: Tile[] = []
  for (let size = side; size >= Math.min(MIN_TILE, side); size /= TILE_RATIO) {
    tiles.push(...tilesOver(width, height, size))
    if (size <= MIN_TILE) break
  }
  return tiles
}

export interface FaceSearch {
  faces: Box[]
  /** Tiles looked at, for the curious. */
  tiles: number
}

/**
 * Finds the faces in a width × height image. `onProgress(done, total)` is
 * called as tiles are looked at; the total grows once, when the finer pass
 * is planned.
 */
export async function findFaces(
  width: number,
  height: number,
  detect: TileDetector,
  onProgress?: (done: number, total: number) => void,
): Promise<FaceSearch> {
  const side = Math.min(width, height)
  let done = 0
  let total = 0
  const run = async (tiles: Tile[]): Promise<Box[]> => {
    const found: Box[] = []
    for (const tile of tiles) {
      found.push(...(await detect(tile)))
      done += 1
      onProgress?.(done, total)
    }
    return found
  }

  /** A second look, centred on the candidate at a third of the tile. */
  const confirm = async (candidates: Box[]): Promise<Box[]> => {
    const accepted: Box[] = []
    for (const candidate of candidates) {
      const size = Math.min(side, Math.max(48, 3 * Math.max(candidate.w, candidate.h)))
      const centreX = candidate.x + candidate.w / 2
      const centreY = candidate.y + candidate.h / 2
      const tile = {
        x: Math.max(0, Math.min(width - size, centreX - size / 2)),
        y: Math.max(0, Math.min(height - size, centreY - size / 2)),
        size,
      }
      const second = (await detect(tile)).filter((box) => overlap(box, candidate).iou > 0.25)
      done += 1
      onProgress?.(done, total)
      const verify = second.length > 0 ? Math.max(...second.map((box) => box.score)) : 0
      if (candidate.score >= SURE_SCORE || (verify >= 0.5 && (candidate.score + verify) / 2 >= 0.6)) {
        accepted.push({ ...candidate, score: Math.max(candidate.score, verify) })
      }
    }
    return accepted
  }

  const main = mainTiles(width, height)
  total = main.length
  const firstCandidates = suppress((await run(main)).filter((box) => box.score >= CANDIDATE_SCORE))
  total += firstCandidates.length
  let accepted = await confirm(firstCandidates)
  let looked = main.length + firstCandidates.length

  const small = accepted.filter((box) => box.w < SMALL_FACE)
  if (small.length > 0 && side > FINE_TILE) {
    const left = Math.max(0, Math.min(...small.map((box) => box.x)) - FINE_MARGIN)
    const top = Math.max(0, Math.min(...small.map((box) => box.y)) - FINE_MARGIN)
    const right = Math.min(width, Math.max(...small.map((box) => box.x + box.w)) + FINE_MARGIN)
    const bottom = Math.min(height, Math.max(...small.map((box) => box.y + box.h)) + FINE_MARGIN)
    const fine = tilesOver(width, height, FINE_TILE, { x: left, y: top, w: right - left, h: bottom - top })
    total += fine.length
    const fresh = suppress((await run(fine)).filter((box) => box.score >= CANDIDATE_SCORE)).filter((box) =>
      accepted.every((kept) => {
        const { iou, iom } = overlap(box, kept)
        return iou <= 0.3 && iom <= 0.6
      }),
    )
    total += fresh.length
    accepted = [...accepted, ...(await confirm(fresh))]
    looked += fine.length + fresh.length
  }

  return { faces: suppress(accepted), tiles: looked }
}

// ---------------------------------------------------------------------------
// Blurring
// ---------------------------------------------------------------------------

export interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

/**
 * The area to blur for a detected face: wider and taller than the box the
 * detector draws, which hugs the eyes and mouth — hair, ears and chin
 * identify people too.
 */
export function blurArea(box: Box): { cx: number; cy: number; rx: number; ry: number } {
  return {
    cx: box.x + box.w / 2,
    cy: box.y + box.h * 0.45,
    rx: box.w * 0.72,
    ry: box.h * 0.9,
  }
}

/**
 * Pixelates each face into about seven blocks across and smooths the blocks,
 * inside an ellipse with a soft edge. Seven blocks leave a head-shaped blur
 * and nothing anyone could recognise — and, unlike a light blur, nothing a
 * sharpening filter could bring back. Changes `image` in place.
 */
export function blurFaces(image: RgbaImage, boxes: Box[]): void {
  const { width, height, data } = image
  for (const box of boxes) {
    const { cx, cy, rx, ry } = blurArea(box)
    const x0 = Math.max(0, Math.floor(cx - rx))
    const y0 = Math.max(0, Math.floor(cy - ry))
    const x1 = Math.min(width, Math.ceil(cx + rx))
    const y1 = Math.min(height, Math.ceil(cy + ry))
    if (x1 <= x0 || y1 <= y0) continue
    const block = Math.max(2, Math.round(Math.max(box.w, box.h) / 7))
    const regionWidth = x1 - x0
    const regionHeight = y1 - y0

    // Block averages over the region.
    const columns = Math.ceil(regionWidth / block)
    const rows = Math.ceil(regionHeight / block)
    const averages = new Float32Array(columns * rows * 3)
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        let r = 0
        let g = 0
        let b = 0
        let count = 0
        for (let y = y0 + row * block; y < Math.min(y1, y0 + (row + 1) * block); y += 1) {
          for (let x = x0 + column * block; x < Math.min(x1, x0 + (column + 1) * block); x += 1) {
            const p = (y * width + x) * 4
            r += data[p]
            g += data[p + 1]
            b += data[p + 2]
            count += 1
          }
        }
        const at = (row * columns + column) * 3
        averages[at] = r / count
        averages[at + 1] = g / count
        averages[at + 2] = b / count
      }
    }

    // Smooth the blocks into one another, then lay them over the face inside
    // the ellipse, fading out over its outer tenth.
    const blockAt = (x: number, y: number, channel: number) => {
      const column = Math.min(columns - 1, Math.max(0, Math.floor((x - x0) / block)))
      const row = Math.min(rows - 1, Math.max(0, Math.floor((y - y0) / block)))
      return averages[(row * columns + column) * 3 + channel]
    }
    const reach = Math.max(1, Math.floor(block / 2))
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const dx = (x + 0.5 - cx) / rx
        const dy = (y + 0.5 - cy) / ry
        const distance = Math.sqrt(dx * dx + dy * dy)
        if (distance >= 1) continue
        const alpha = distance < 0.9 ? 1 : (1 - distance) / 0.1
        const p = (y * width + x) * 4
        for (let channel = 0; channel < 3; channel += 1) {
          // A 3 × 3 sample of blocks around the pixel: blocks without hard edges.
          let sum = 0
          for (const oy of [-reach, 0, reach]) for (const ox of [-reach, 0, reach]) sum += blockAt(x + ox, y + oy, channel)
          const smooth = sum / 9
          data[p + channel] = Math.round(alpha * smooth + (1 - alpha) * data[p + channel])
        }
      }
    }
  }
}
