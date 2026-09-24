import { supabase } from './supabase'

/**
 * Media uploads — building photos, panoramas, photo-spot samples.
 *
 * Everything lives in one public Supabase Storage bucket called `media`.
 * Public means anyone can READ a file by URL (the mobile app needs that with
 * no login); writing still requires an authenticated admin, enforced by the
 * storage policies in supabase/schema.sql.
 *
 * Why we compress in the browser before uploading:
 *   - The free tier gives 1 GB of storage and 5 GB of egress per month. A raw
 *     phone photo is 4-8 MB; at 200 KB we fit ~5,000 photos instead of ~150.
 *   - Visitors load these over campus wifi on a phone.
 * The admin drags in whatever came off their camera and never thinks about it.
 */

export const MEDIA_BUCKET = 'media'

/** Folders inside the bucket, one per kind of record. */
export const MEDIA_FOLDERS = {
  buildings: 'buildings',
  touristSpots: 'tourist-spots',
  photoSpots: 'photo-spots',
  floorPlans: 'floor-plans',
} as const

export type MediaFolder = (typeof MEDIA_FOLDERS)[keyof typeof MEDIA_FOLDERS]

export type OutputFormat = 'image/webp' | 'image/jpeg'

export interface CompressOptions {
  /** Longest edge, in pixels. Images smaller than this are never upscaled. */
  maxWidth: number
  /** Encoder quality, 0-1. */
  quality: number
  /** Defaults to WebP; see the panorama preset for the one exception. */
  format?: OutputFormat
}

export const IMAGE_PRESETS = {
  /** Gallery and detail-screen photos. */
  photo: { maxWidth: 1600, quality: 0.82 },
  /** Map cards and list rows — loaded many at a time, so kept tiny. */
  thumbnail: { maxWidth: 400, quality: 0.75 },
  /**
   * 360° panoramas need the resolution or they look smeared in the viewer.
   *
   * JPEG, not WebP, and this is the only asset that differs. A panorama is the
   * one image uploaded here that becomes an OpenGL texture rather than being
   * shown in an ordinary image view, and the mobile GPU texture path does not
   * decode WebP — it reports success and yields a blank texture, which renders
   * as a black 360° view with no error anywhere.
   *
   * Everything else stays WebP, where the ~25% saving matters against the 5 GB
   * monthly egress and no GPU is involved.
   */
  panorama: { maxWidth: 4096, quality: 0.85, format: 'image/jpeg' },
} as const satisfies Record<string, CompressOptions>

/** File extension matching an output format. */
function extensionFor(format: OutputFormat): string {
  return format === 'image/jpeg' ? 'jpg' : 'webp'
}

/** Formats the admin may drop onto the upload zone. */
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

/** Rejected before any work happens, so a 40 MB RAW file fails fast. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024 // 25 MB

/**
 * Smallest picture worth publishing, measured on the longest edge.
 *
 * Compression never upscales, so whatever is dropped here is the best the app
 * will ever have. A picture saved from an image search is typically 250-350 px
 * wide, and stretched across a phone's detail header that is a blurred smear —
 * which is exactly what happened to the first set of campus photographs. This
 * is the floor that stops it silently happening again.
 */
export const MIN_LONG_EDGE = 900

/** Below this it is publishable but noticeably soft on a large phone. */
export const GOOD_LONG_EDGE = 1400

// -----------------------------------------------------------------------------
// The cover frame
// -----------------------------------------------------------------------------

/**
 * The detail screen's photographic header, in points: HERO_HEIGHT from the
 * mobile app's ParallaxHero against a reference phone width.
 *
 * A cover is stored already cropped to this shape. The app scales it to fill,
 * so a photograph of any other proportion is cropped by the phone — silently,
 * and differently on every handset. Cropping here instead means the framing the
 * admin approves is the framing every visitor sees.
 */
export const COVER_FRAME_WIDTH = 393
export const COVER_FRAME_HEIGHT = 330
export const COVER_ASPECT = COVER_FRAME_WIDTH / COVER_FRAME_HEIGHT

/** Three times the frame — sharp on the densest phone screens, and no larger. */
export const COVER_OUTPUT_WIDTH = 1179

/** Below this the crop has zoomed in far enough that the cover will look soft. */
export const COVER_MIN_OUTPUT_WIDTH = 800

/**
 * Phones are not all 393 points wide. A narrower one trims the sides of this
 * frame and a wider one trims the top and bottom, by about this fraction of
 * each edge — which is why the cropper draws a guide inside its frame rather
 * than pretending the whole rectangle is guaranteed.
 */
export const COVER_SAFE_INSET = 0.045

/**
 * Fetch an image from the bucket as both a decoded bitmap (to crop from) and a
 * blob (to display without a second download).
 *
 * Deliberately not an `<img crossOrigin>`: a tainted canvas only fails at
 * `toBlob`, after the admin has finished framing the picture, and the error it
 * throws says nothing about why. Fetching first fails immediately and audibly.
 */
export async function fetchBitmap(url: string): Promise<{ bitmap: ImageBitmap; blob: Blob }> {
  const response = await fetch(url, { mode: 'cors', cache: 'force-cache' })
  if (!response.ok) {
    throw new Error(`Could not load that photo to crop it (${response.status}).`)
  }

  const blob = await response.blob()
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  return { bitmap, blob }
}

// -----------------------------------------------------------------------------
// Compression
// -----------------------------------------------------------------------------

/**
 * Resize and re-encode an image using a canvas.
 *
 * `imageOrientation: 'from-image'` applies the EXIF rotation flag, otherwise
 * photos taken in portrait on a phone come out sideways — canvas ignores EXIF
 * by default and this is the classic bug it causes.
 */
export interface CompressedImage {
  blob: Blob
  /** Pixel size of the chosen file, before any resizing. */
  sourceWidth: number
  sourceHeight: number
}

export async function compressImage(
  file: Blob,
  options: CompressOptions = IMAGE_PRESETS.photo,
): Promise<CompressedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })

  try {
    const scale = Math.min(1, options.maxWidth / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not get a 2D canvas context to compress the image.')

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, width, height)

    const format = options.format ?? 'image/webp'
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, format, options.quality),
    )
    if (!blob) throw new Error(`The browser could not encode this image as ${format}.`)

    return { blob, sourceWidth: bitmap.width, sourceHeight: bitmap.height }
  } finally {
    bitmap.close()
  }
}

// -----------------------------------------------------------------------------
// Paths and URLs
// -----------------------------------------------------------------------------

/**
 * `buildings/<record id>/<random>.webp`
 *
 * Grouping by record id means deleting a building can delete its whole folder,
 * and the random name means re-uploading never collides or serves a stale
 * cached file.
 */
function buildObjectPath(
  folder: MediaFolder,
  recordId: string,
  name: string,
  format: OutputFormat = 'image/webp',
): string {
  return `${folder}/${recordId}/${name}.${extensionFor(format)}`
}

/** Prefix that marks the small version of a photo. */
const THUMBNAIL_PREFIX = 'thumb_'

/**
 * Derives a photo's thumbnail URL from its full-size URL.
 *
 * The schema stores one URL per photo in `photos`, with no column for a second
 * size — so the pair share a filename and differ only by this prefix, letting
 * any client compute one from the other. Both apps use it to load 20 KB per
 * map card instead of 200 KB.
 */
export function toThumbnailUrl(url: string): string {
  const cut = url.lastIndexOf('/')
  if (cut === -1) return url
  return `${url.slice(0, cut + 1)}${THUMBNAIL_PREFIX}${url.slice(cut + 1)}`
}

/** The CDN URL stored in the `photos` / `cover_photo` columns. */
export function getPublicUrl(path: string): string {
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Recover the storage path from a stored public URL, so a photo removed in the
 * form can also be removed from the bucket instead of orphaning it.
 * Returns null for URLs that did not come from our bucket.
 */
export function getPathFromPublicUrl(url: string): string | null {
  const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`
  const index = url.indexOf(marker)
  if (index === -1) return null
  return decodeURIComponent(url.slice(index + marker.length))
}

// -----------------------------------------------------------------------------
// Upload / delete
// -----------------------------------------------------------------------------

export interface UploadedImage {
  /** Full-size image — this is what gets stored in the `photos` column. */
  url: string
  /** Small version. Always `toThumbnailUrl(url)`, returned here for convenience. */
  thumbnailUrl: string
  /** Bytes actually stored, both versions combined. Useful for a quota readout. */
  bytes: number
  /** Set when the picture is usable but smaller than it ought to be. */
  warning?: string
}

export function assertUploadable(file: File): void {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    throw new Error(
      `"${file.name}" is a ${file.type || 'unknown'} file. Please use JPG, PNG, WebP or AVIF.`,
    )
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ` +
        `${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`,
    )
  }
}

async function putObject(
  path: string,
  blob: Blob,
  contentType: OutputFormat = 'image/webp',
): Promise<void> {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType,
    // Filenames are random and never reused, so the file at a given URL can
    // never change. Caching it for a year cuts repeat egress to nothing.
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw new Error(`Upload failed: ${error.message}`)
}

/**
 * Compress one image into a full-size and a thumbnail version and upload both.
 * Used by the drag-and-drop photo field on the building and spot forms.
 */
export async function uploadImage(
  file: File,
  folder: MediaFolder,
  recordId: string,
  preset: CompressOptions = IMAGE_PRESETS.photo,
): Promise<UploadedImage> {
  assertUploadable(file)

  // The full-size pass first, so a picture too small to publish is rejected
  // before a second encode is spent on it.
  const full = await compressImage(file, preset)
  const longEdge = Math.max(full.sourceWidth, full.sourceHeight)

  if (longEdge < MIN_LONG_EDGE) {
    throw new Error(
      `“${file.name}” is only ${full.sourceWidth}x${full.sourceHeight} pixels. ` +
        `Photos need at least ${MIN_LONG_EDGE} pixels on the longest side, or they ` +
        `look blurred in the app. Use the original photograph rather than a copy ` +
        `saved from a web page.`,
    )
  }

  const thumb = await compressImage(file, IMAGE_PRESETS.thumbnail)

  // One name for both sizes, so toThumbnailUrl() can derive the small one.
  const name = crypto.randomUUID()
  const fullPath = buildObjectPath(folder, recordId, name)
  const thumbPath = buildObjectPath(folder, recordId, `${THUMBNAIL_PREFIX}${name}`)

  await Promise.all([putObject(fullPath, full.blob), putObject(thumbPath, thumb.blob)])

  return {
    url: getPublicUrl(fullPath),
    thumbnailUrl: getPublicUrl(thumbPath),
    bytes: full.blob.size + thumb.blob.size,
    warning:
      longEdge < GOOD_LONG_EDGE
        ? `“${file.name}” is ${full.sourceWidth}x${full.sourceHeight} — it will look ` +
          `soft on a large phone. A sharper copy would be worth replacing it with.`
        : undefined,
  }
}

/**
 * Upload an already-cropped cover.
 *
 * The blob arrives from the cropper at the exact frame proportion and is stored
 * as-is; re-encoding a picture that has just been encoded only loses detail. A
 * thumbnail is still made, because the map card and the list rows ask for one
 * with `toThumbnailUrl` and would otherwise pull the full-size file.
 */
export async function uploadCoverImage(
  blob: Blob,
  folder: MediaFolder,
  recordId: string,
): Promise<UploadedImage> {
  const thumb = await compressImage(blob, IMAGE_PRESETS.thumbnail)

  // `cover_` only marks these in the bucket listing; nothing parses it.
  const name = `cover_${crypto.randomUUID()}`
  const fullPath = buildObjectPath(folder, recordId, name)
  const thumbPath = buildObjectPath(folder, recordId, `${THUMBNAIL_PREFIX}${name}`)

  await Promise.all([putObject(fullPath, blob), putObject(thumbPath, thumb.blob)])

  return {
    url: getPublicUrl(fullPath),
    thumbnailUrl: getPublicUrl(thumbPath),
    bytes: blob.size + thumb.blob.size,
  }
}

/**
 * True for a cover that came out of the cropper, and so is already the right
 * shape. Read off the filename `uploadCoverImage` writes, because the schema
 * has one URL column and nowhere to record this properly.
 */
export function isFramedCover(url: string): boolean {
  return /\/cover_[^/]+$/.test(url)
}

/** Panoramas get no thumbnail — nothing lists them at small size. */
export async function uploadPanorama(
  file: File,
  folder: MediaFolder,
  recordId: string,
): Promise<string> {
  assertUploadable(file)

  const { format } = IMAGE_PRESETS.panorama
  const { blob } = await compressImage(file, IMAGE_PRESETS.panorama)
  const path = buildObjectPath(folder, recordId, `panorama_${crypto.randomUUID()}`, format)
  await putObject(path, blob, format)

  return getPublicUrl(path)
}

/** Floor plans narrower than this on their longest side are too coarse to read room numbers from. */
export const MIN_PLAN_LONG_EDGE = 800

/**
 * Upload a floor plan image.
 *
 * JPEG rather than WebP, as for panoramas: the app lays the plan over its
 * map with the map engine's own image loader rather than an ordinary image
 * view. 2048 px on the longest side keeps room numbers legible across a
 * large building while staying well inside what phone GPUs accept as a
 * texture. No thumbnail — nothing lists plans at small size.
 */
export async function uploadFloorPlan(
  file: File,
  buildingId: string,
): Promise<{ url: string; aspect: number }> {
  assertUploadable(file)
  const preset = { maxWidth: 2048, quality: 0.9, format: 'image/jpeg' } as const
  const { blob, sourceWidth, sourceHeight } = await compressImage(file, preset)
  if (Math.max(sourceWidth, sourceHeight) < MIN_PLAN_LONG_EDGE) {
    throw new Error(
      `“${file.name}” is only ${sourceWidth}x${sourceHeight} pixels. A floor plan needs at ` +
        `least ${MIN_PLAN_LONG_EDGE} pixels on the longest side for room names to be readable.`,
    )
  }
  const path = buildObjectPath(MEDIA_FOLDERS.floorPlans, buildingId, `plan_${crypto.randomUUID()}`, preset.format)
  await putObject(path, blob, preset.format)
  return { url: getPublicUrl(path), aspect: sourceHeight / sourceWidth }
}

/**
 * Delete files by their public URL, including each photo's thumbnail. Ignores
 * URLs from anywhere else, so it is safe to hand it the whole `photos` array.
 */
export async function deleteByUrl(...urls: string[]): Promise<void> {
  const paths = urls
    .flatMap((url) => [url, toThumbnailUrl(url)])
    .map(getPathFromPublicUrl)
    .filter((path): path is string => path !== null)

  if (paths.length === 0) return

  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(paths)
  if (error) throw new Error(`Could not delete media: ${error.message}`)
}
