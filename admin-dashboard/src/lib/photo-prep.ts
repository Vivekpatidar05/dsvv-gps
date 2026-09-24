import { assessPhoto, JUDGE_LONG_EDGE, type PhotoQuality } from './photo-quality'
import { blurArea, blurFaces, findFaces, type Box } from './face-blur'
import { loadFaceDetector, tileDetectorFor } from './face-detector'

/**
 * Everything checked about a photo before it is uploaded: its light and
 * sharpness (photo-quality.ts) and the faces in it (face-blur.ts). Browser
 * only — it decodes the picture onto canvases.
 */

/** Faces are looked for on a copy this size on the longest side — the size tested. */
const DETECT_LONG_EDGE = 1600
/** The blurred copy is never larger than this; uploads are resized to 1600 anyway. */
const MAX_OUTPUT_EDGE = 4096

export interface PreparedPhoto {
  file: File
  /** The picture, the right way up. */
  bitmap: ImageBitmap
  width: number
  height: number
  /** An object URL of the file, for showing it. */
  preview: string
  /** In the picture's own pixels. */
  faces: Box[]
  /** 'unavailable' when this browser could not run the face finder. */
  faceCheck: 'done' | 'unavailable'
  quality: PhotoQuality
}

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('This browser cannot prepare photos for upload.')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

function scaled(bitmap: ImageBitmap, longEdge: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D; scale: number } {
  const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height))
  const { canvas, context } = canvasOf(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)))
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return { canvas, context, scale }
}

export async function preparePhoto(
  file: File,
  onProgress?: (share: number) => void,
): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const judge = scaled(bitmap, JUDGE_LONG_EDGE)
    const quality = assessPhoto(judge.context.getImageData(0, 0, judge.canvas.width, judge.canvas.height))

    let faces: Box[] = []
    let faceCheck: PreparedPhoto['faceCheck'] = 'done'
    try {
      const detector = await loadFaceDetector()
      const search = scaled(bitmap, DETECT_LONG_EDGE)
      const found = await findFaces(
        search.canvas.width,
        search.canvas.height,
        tileDetectorFor(detector, search.canvas),
        (done, total) => onProgress?.(total > 0 ? done / total : 0),
      )
      // Back to the picture's own pixels.
      faces = found.faces.map((box) => ({
        x: box.x / search.scale,
        y: box.y / search.scale,
        w: box.w / search.scale,
        h: box.h / search.scale,
        score: box.score,
      }))
    } catch {
      faceCheck = 'unavailable'
    }

    return {
      file,
      bitmap,
      width: bitmap.width,
      height: bitmap.height,
      preview: URL.createObjectURL(file),
      faces,
      faceCheck,
      quality,
    }
  } catch (caught) {
    bitmap.close()
    throw caught
  }
}

export function releasePhoto(prepared: PreparedPhoto): void {
  prepared.bitmap.close()
  URL.revokeObjectURL(prepared.preview)
}

/**
 * The photo with `faces` blurred, as a high-quality JPEG ready for the usual
 * upload (which resizes and compresses it). Only the face areas are read and
 * rewritten, so even a large photo takes a moment. With no faces, the
 * original file is returned untouched.
 */
export async function withFacesBlurred(prepared: PreparedPhoto, faces: Box[]): Promise<File> {
  if (faces.length === 0) return prepared.file
  const { canvas, context, scale } = scaled(prepared.bitmap, MAX_OUTPUT_EDGE)
  for (const face of faces) {
    const box = { x: face.x * scale, y: face.y * scale, w: face.w * scale, h: face.h * scale, score: face.score }
    const area = blurArea(box)
    const x0 = Math.max(0, Math.floor(area.cx - area.rx))
    const y0 = Math.max(0, Math.floor(area.cy - area.ry))
    const x1 = Math.min(canvas.width, Math.ceil(area.cx + area.rx))
    const y1 = Math.min(canvas.height, Math.ceil(area.cy + area.ry))
    if (x1 <= x0 || y1 <= y0) continue
    const region = context.getImageData(x0, y0, x1 - x0, y1 - y0)
    blurFaces(region, [{ ...box, x: box.x - x0, y: box.y - y0 }])
    context.putImageData(region, x0, y0)
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95))
  if (!blob) throw new Error('The browser could not save the blurred photo.')
  const name = prepared.file.name.replace(/\.[^.]+$/, '') + '.jpg'
  return new File([blob], name, { type: 'image/jpeg' })
}
