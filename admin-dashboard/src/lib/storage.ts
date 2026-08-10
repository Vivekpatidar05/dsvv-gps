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
} as const

export type MediaFolder = (typeof MEDIA_FOLDERS)[keyof typeof MEDIA_FOLDERS]

export interface CompressOptions {
  /** Longest edge, in pixels. Images smaller than this are never upscaled. */
  maxWidth: number
  /** WebP quality, 0-1. */
  quality: number
}

export const IMAGE_PRESETS = {
  /** Gallery and detail-screen photos. */
  photo: { maxWidth: 1600, quality: 0.82 },
  /** Map cards and list rows — loaded many at a time, so kept tiny. */
  thumbnail: { maxWidth: 400, quality: 0.75 },
  /** 360° panoramas need the resolution or they look smeared in the viewer. */
  panorama: { maxWidth: 4096, quality: 0.85 },
} as const satisfies Record<string, CompressOptions>

/** Formats the admin may drop onto the upload zone. */
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

/** Rejected before any work happens, so a 40 MB RAW file fails fast. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024 // 25 MB

// -----------------------------------------------------------------------------
// Compression
// -----------------------------------------------------------------------------

/**
 * Resize and re-encode an image to WebP using a canvas.
 *
 * `imageOrientation: 'from-image'` applies the EXIF rotation flag, otherwise
 * photos taken in portrait on a phone come out sideways — canvas ignores EXIF
 * by default and this is the classic bug it causes.
 */
export async function compressImage(
  file: File,
  options: CompressOptions = IMAGE_PRESETS.photo,
): Promise<Blob> {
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

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', options.quality),
    )
    if (!blob) throw new Error('The browser could not encode this image as WebP.')

    return blob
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
function buildObjectPath(folder: MediaFolder, recordId: string, prefix = ''): string {
  return `${folder}/${recordId}/${prefix}${crypto.randomUUID()}.webp`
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
  /** Full-size image — shown on the building detail screen. */
  url: string
  /** Small version — shown in map cards and list rows. */
  thumbnailUrl: string
  /** Bytes actually stored, both versions combined. Useful for a quota readout. */
  bytes: number
}

function assertUploadable(file: File): void {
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

async function putObject(path: string, blob: Blob): Promise<void> {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType: 'image/webp',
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

  const [full, thumb] = await Promise.all([
    compressImage(file, preset),
    compressImage(file, IMAGE_PRESETS.thumbnail),
  ])

  const fullPath = buildObjectPath(folder, recordId)
  const thumbPath = buildObjectPath(folder, recordId, 'thumb_')

  await Promise.all([putObject(fullPath, full), putObject(thumbPath, thumb)])

  return {
    url: getPublicUrl(fullPath),
    thumbnailUrl: getPublicUrl(thumbPath),
    bytes: full.size + thumb.size,
  }
}

/** Panoramas get no thumbnail — nothing lists them at small size. */
export async function uploadPanorama(
  file: File,
  folder: MediaFolder,
  recordId: string,
): Promise<string> {
  assertUploadable(file)

  const blob = await compressImage(file, IMAGE_PRESETS.panorama)
  const path = buildObjectPath(folder, recordId, 'panorama_')
  await putObject(path, blob)

  return getPublicUrl(path)
}

/**
 * Delete files by their public URL. Ignores URLs from anywhere else, so it is
 * safe to hand it the whole `photos` array.
 */
export async function deleteByUrl(...urls: string[]): Promise<void> {
  const paths = urls
    .map(getPathFromPublicUrl)
    .filter((path): path is string => path !== null)

  if (paths.length === 0) return

  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(paths)
  if (error) throw new Error(`Could not delete media: ${error.message}`)
}
