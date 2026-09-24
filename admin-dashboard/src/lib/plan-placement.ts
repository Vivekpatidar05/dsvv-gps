import { makeFrame, type LngLat } from './geo'

/**
 * Where a floor plan image sits on the map.
 *
 * A plan drawn to scale needs only three numbers to land on the satellite
 * view: where its middle is, how wide it is, and how far it is turned. The
 * editor gives staff two handles — the middle to move it, a corner to turn
 * and resize it — and the image keeps its own proportions throughout, so it
 * can never be stretched out of shape.
 *
 * What is stored (floor_plans.corners) is the four corners, [lng, lat], in
 * the order the maps want them: top-left, top-right, bottom-right,
 * bottom-left of the image.
 *
 * Pure, and checked by scripts/test-indoor-graph.mjs.
 */

export interface Placement {
  centre: LngLat
  /** Width of the image on the ground, metres. */
  width: number
  /** Image height ÷ width. */
  aspect: number
  /** Which way the top of the image points, degrees clockwise from north. */
  rotation: number
}

export type Corners = [LngLat, LngLat, LngLat, LngLat]

const RADIANS = Math.PI / 180

/** Turn (x east, y north) clockwise by `degrees`. */
function turn(x: number, y: number, degrees: number): { x: number; y: number } {
  const cos = Math.cos(degrees * RADIANS)
  const sin = Math.sin(degrees * RADIANS)
  return { x: x * cos + y * sin, y: -x * sin + y * cos }
}

export function cornersOf(placement: Placement): Corners {
  const frame = makeFrame(placement.centre)
  const halfWidth = placement.width / 2
  const halfHeight = (placement.width * placement.aspect) / 2
  const offsets: [number, number][] = [
    [-halfWidth, halfHeight],
    [halfWidth, halfHeight],
    [halfWidth, -halfHeight],
    [-halfWidth, -halfHeight],
  ]
  return offsets.map(([x, y]) => frame.toLngLat(turn(x, y, placement.rotation))) as Corners
}

/** The placement that stored corners describe. */
export function placementFromCorners(corners: Corners): Placement {
  const centre: LngLat = [
    (corners[0][0] + corners[1][0] + corners[2][0] + corners[3][0]) / 4,
    (corners[0][1] + corners[1][1] + corners[2][1] + corners[3][1]) / 4,
  ]
  const frame = makeFrame(centre)
  const [topLeft, topRight, bottomRight] = corners.map(frame.toLocal)
  const width = Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y)
  const height = Math.hypot(bottomRight.x - topRight.x, bottomRight.y - topRight.y)
  // Bearing of the top edge, left to right, is the rotation plus 90°.
  const topEdge = (Math.atan2(topRight.x - topLeft.x, topRight.y - topLeft.y) / RADIANS + 360) % 360
  return {
    centre,
    width,
    aspect: width > 0 ? height / width : 1,
    rotation: (topEdge - 90 + 360) % 360,
  }
}

/** Smallest and largest a plan may be made by dragging, metres. */
export const MIN_PLAN_WIDTH = 3
export const MAX_PLAN_WIDTH = 500

/**
 * The placement after the top-right handle is dragged to `handle`: turned
 * and scaled about the middle, proportions kept.
 */
export function withTopRightAt(placement: Placement, handle: LngLat): Placement {
  const frame = makeFrame(placement.centre)
  const v = frame.toLocal(handle)
  const reach = Math.hypot(v.x, v.y)
  if (reach < 0.5) return placement
  // The unturned top-right corner sits at bearing atan2(w/2, h/2) from the middle.
  const cornerBearing = Math.atan2(1, placement.aspect) / RADIANS
  const handleBearing = (Math.atan2(v.x, v.y) / RADIANS + 360) % 360
  const width = Math.min(
    MAX_PLAN_WIDTH,
    Math.max(MIN_PLAN_WIDTH, (2 * reach) / Math.sqrt(1 + placement.aspect * placement.aspect)),
  )
  return { ...placement, width, rotation: (handleBearing - cornerBearing + 360) % 360 }
}

/**
 * Where a newly uploaded plan starts: over the building, as wide as its
 * outline when there is one (else 40 m), square to north. Staff then turn
 * and fit it to the roof on the satellite view.
 */
export function startingPlacement(
  centre: LngLat,
  aspect: number,
  outline: LngLat[] | null,
): Placement {
  if (outline && outline.length >= 3) {
    const frame = makeFrame(centre)
    const local = outline.map(frame.toLocal)
    const width = Math.max(...local.map((p) => p.x)) - Math.min(...local.map((p) => p.x))
    const middle = frame.toLngLat({
      x: (Math.max(...local.map((p) => p.x)) + Math.min(...local.map((p) => p.x))) / 2,
      y: (Math.max(...local.map((p) => p.y)) + Math.min(...local.map((p) => p.y))) / 2,
    })
    return {
      centre: middle,
      width: Math.min(MAX_PLAN_WIDTH, Math.max(MIN_PLAN_WIDTH, width)),
      aspect,
      rotation: 0,
    }
  }
  return { centre, width: 40, aspect, rotation: 0 }
}
