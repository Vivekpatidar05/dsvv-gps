import { useId, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Crop,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
  TriangleAlert,
  UploadCloud,
} from 'lucide-react'
import {
  ACCEPTED_IMAGE_TYPES,
  assertUploadable,
  COVER_ASPECT,
  deleteByUrl,
  isFramedCover,
  MIN_LONG_EDGE,
  toThumbnailUrl,
  uploadCoverImage,
  uploadImage,
  type MediaFolder,
} from '@/lib/storage'
import { useToast } from '@/lib/toast-context'
import { preparePhoto, releasePhoto, withFacesBlurred, type PreparedPhoto } from '@/lib/photo-prep'
import type { Box } from '@/lib/face-blur'
import { CoverCropper } from './CoverCropper'
import { PhotoReview } from './PhotoReview'

interface PhotoUploaderProps {
  photos: string[]
  folder: MediaFolder
  /** Where in the bucket these belong. For a new record, generated up front. */
  recordId: string
  onPhotosChange: (photos: string[]) => void
  /**
   * Omit both cover props for records with no cover_photo column — photo spots
   * store a flat list of samples, so the star control is hidden there rather
   * than offering a choice that has nowhere to be saved.
   */
  coverPhoto?: string | null
  onCoverChange?: (cover: string | null) => void
  /** The record's name and category, drawn into the cropper's phone mock. */
  title?: string
  category?: string | null
}

/**
 * Drag photos in; they are compressed to WebP in the browser and uploaded to
 * Supabase Storage before the form is saved.
 *
 * Reordering uses arrow buttons rather than HTML5 drag-and-drop: dragging is
 * unusable on a touchscreen and invisible to a keyboard, and staff will do
 * this on whatever device is to hand.
 */
export function PhotoUploader({
  photos,
  folder,
  recordId,
  onPhotosChange,
  coverPhoto = null,
  onCoverChange,
  title = '',
  category = null,
}: PhotoUploaderProps) {
  const supportsCover = typeof onCoverChange === 'function'

  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const { show } = useToast()

  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(0)
  /** The photo being checked for faces and light, and how far along. */
  const [checking, setChecking] = useState<{ position: string; share: number } | null>(null)
  /** The photo waiting for the person to look at it, and how to answer. */
  const [review, setReview] = useState<{
    photo: PreparedPhoto
    position: string
    answer: (faces: Box[] | null) => void
  } | null>(null)

  /** The photo currently open in the cropper, or null when it is closed. */
  const [cropSource, setCropSource] = useState<string | null>(null)
  const [cropBusy, setCropBusy] = useState(false)

  /**
   * Files this session put in the bucket. A photo replaced by its own framed
   * copy is unreferenced the moment the swap happens; if it was uploaded just
   * now the form's save-time cleanup has never heard of it, so it would be left
   * behind for good. Deleting it here is safe precisely because nothing but
   * this session has ever pointed at it.
   */
  const sessionUploads = useRef(new Set<string>())

  /**
   * The photograph the current cover was framed from.
   *
   * Only known for a cover framed in this session, which is enough: it stops
   * "Adjust framing" from re-cropping a crop, the one way this editor could
   * still lose detail now that the original is kept.
   */
  const coverSource = useRef<string | null>(null)

  /**
   * The photos and cover as they are now, read when a batch finishes. Each
   * photo is checked for faces and light first, and may wait on a review, so
   * a batch takes a while — long enough for more photos to be added. Both
   * batches adding to the list they started with would leave only the last
   * one's photos on the form.
   */
  const photosRef = useRef(photos)
  photosRef.current = photos
  const coverRef = useRef(coverPhoto)
  coverRef.current = coverPhoto

  /**
   * Batches run one after another. Two at once would each open their own
   * review of a photo in the one review dialog, and the batch whose review
   * was replaced would wait for an answer that never comes.
   */
  const batches = useRef<Promise<void>>(Promise.resolve())

  function addFiles(fileList: FileList | null) {
    // Copied now: the input is emptied as soon as this returns.
    const files = fileList ? Array.from(fileList) : []
    if (files.length === 0) return
    setUploading((count) => count + files.length)
    batches.current = batches.current.then(() => handleFiles(files)).catch(() => undefined)
  }

  async function handleFiles(files: File[]) {
    // Sequential, not parallel: a staff member dropping twenty photos on
    // campus wifi would otherwise open twenty simultaneous uploads and stall
    // them all.
    //
    // Each photo is checked first — sharpness, light, and faces, which are
    // blurred before anything leaves the computer. A photo with anything to
    // look at is shown for a decision; a clean one goes straight up.
    const uploaded: string[] = []
    const warnings: string[] = []
    let facesBlurred = 0
    for (const [index, file] of files.entries()) {
      const position = files.length > 1 ? `Photo ${index + 1} of ${files.length}` : 'Photo'
      let prepared: PreparedPhoto | null = null
      try {
        assertUploadable(file)
        setChecking({ position, share: 0 })
        prepared = await preparePhoto(file, (share) => setChecking({ position, share }))
        setChecking(null)

        let upload: File = file
        const worthALook =
          prepared.faces.length > 0 ||
          prepared.quality.warnings.length > 0 ||
          prepared.faceCheck === 'unavailable'
        if (worthALook) {
          const photo = prepared
          const faces = await new Promise<Box[] | null>((answer) => setReview({ photo, position, answer }))
          setReview(null)
          if (faces === null) continue
          upload = await withFacesBlurred(prepared, faces)
          facesBlurred += faces.length
        }

        const result = await uploadImage(upload, folder, recordId)
        uploaded.push(result.url)
        sessionUploads.current.add(result.url)
        if (result.warning) warnings.push(result.warning)
      } catch (caught) {
        show(caught instanceof Error ? caught.message : `Could not upload ${file.name}.`, 'error')
      } finally {
        setChecking(null)
        if (prepared) releasePhoto(prepared)
        setUploading((count) => count - 1)
      }
    }

    // Shown one at a time and after the success message, so a batch where every
    // picture is small does not bury the fact that they did upload.
    for (const warning of warnings) show(warning, 'info')

    if (uploaded.length === 0) return

    const next = [...photosRef.current, ...uploaded]
    photosRef.current = next
    onPhotosChange(next)

    show(
      `${uploaded.length} ${uploaded.length === 1 ? 'photo' : 'photos'} uploaded` +
        (facesBlurred > 0 ? ` — ${facesBlurred} ${facesBlurred === 1 ? 'face' : 'faces'} blurred.` : '.'),
    )

    // First photo in becomes the cover unless one is already chosen — and the
    // framing step follows straight on, because a cover left unframed is
    // cropped by the phone instead, which is the whole problem.
    if (supportsCover && !coverRef.current) {
      coverRef.current = next[0]
      onCoverChange?.(next[0])
      setCropSource(next[0])
    }
  }

  /**
   * Store the framed copy as the cover and leave the gallery alone.
   *
   * The first version of this put the framed copy in the original's place and
   * deleted the file, to stop the phone's header paging through the same
   * picture twice. That was the wrong trade: it silently replaced good
   * photographs with smaller crops of themselves, and on a picture that was
   * already small it replaced it with a far smaller one. A cover is a derived
   * image. It must never cost the photograph it was derived from.
   *
   * So the framed copy lives only in `cover_photo`. The gallery keeps the real
   * photographs, and the header shows the framed crop first and the full
   * picture after it.
   */
  async function applyCrop(blob: Blob) {
    const source = cropSource
    if (!source) return

    setCropBusy(true)
    try {
      const framed = await uploadCoverImage(blob, folder, recordId)
      const superseded = coverPhoto

      onCoverChange?.(framed.url)
      sessionUploads.current.add(framed.url)
      coverSource.current = source

      // Only a framed cover this session created is safe to remove now: it was
      // never referenced anywhere but the field we have just overwritten. One
      // that predates this session is still what the saved row points at, and
      // deleting it would break that row if the form is abandoned.
      if (superseded && isFramedCover(superseded) && sessionUploads.current.delete(superseded)) {
        void deleteByUrl(superseded).catch(() => {})
      }

      setCropSource(null)
      show('Cover framing saved. The original photo is untouched.')
    } catch (caught) {
      show(
        caught instanceof Error ? caught.message : 'Could not save the cover framing.',
        'error',
      )
    } finally {
      setCropBusy(false)
    }
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= photos.length) return

    const next = [...photos]
    ;[next[index], next[target]] = [next[target], next[index]]
    onPhotosChange(next)
  }

  function remove(url: string) {
    const next = photos.filter((photo) => photo !== url)
    onPhotosChange(next)
    // The removed photo cannot stay as the cover; fall back to the first left.
    if (coverPhoto === url) onCoverChange?.(next[0] ?? null)
  }

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          addFiles(event.dataTransfer.files)
        }}
        className={`rounded-card border-2 border-dashed p-6 text-center transition ${
          dragging ? 'border-accent bg-accent-lt' : 'border-line bg-paper/50'
        }`}
      >
        <span className="mx-auto grid size-11 place-items-center rounded-xl bg-accent-lt">
          <UploadCloud className="size-5 text-accent" aria-hidden />
        </span>
        <p className="mt-3 text-sm font-medium">Drag photos here</p>
        <p className="mt-1 text-xs text-muted">
          JPG, PNG, WebP or AVIF, at least {MIN_LONG_EDGE} pixels on the longest side.
          Resized and compressed automatically — drop the originals straight off the
          camera rather than a copy saved from a web page.
        </p>

        <label
          htmlFor={inputId}
          className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-medium transition hover:border-brand/30 hover:text-brand"
        >
          <ImagePlus className="size-4" aria-hidden />
          Choose files
        </label>
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_IMAGE_TYPES.join(',')}
          className="sr-only"
          onChange={(event) => {
            addFiles(event.target.files)
            // Reset so re-picking the same file fires change again.
            event.target.value = ''
          }}
        />

        {uploading > 0 && (
          <p className="mt-3 flex items-center justify-center gap-2 text-sm text-muted" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {checking
              ? `${checking.position}: checking for faces and light… ${Math.round(checking.share * 100)}%`
              : `Uploading ${uploading} ${uploading === 1 ? 'photo' : 'photos'}…`}
          </p>
        )}
      </div>

      {/*
        What the phone will actually show. A cover that has been through the
        cropper is stored at exactly this shape and needs no interpretation; one
        that has not is cropped by the phone, differently on every handset, and
        that is worth saying plainly rather than leaving to be discovered after
        publishing.
      */}
      {supportsCover && coverPhoto && (
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-card border border-line bg-paper/50 p-4">
          <div
            className="w-40 shrink-0 overflow-hidden rounded-xl border border-line bg-white"
            style={{ aspectRatio: `${COVER_ASPECT}` }}
          >
            <img src={coverPhoto} alt="" className="size-full object-cover" />
          </div>

          <div className="min-w-48 flex-1">
            {isFramedCover(coverPhoto) ? (
              <>
                <p className="text-sm font-medium">Framed for the app</p>
                <p className="mt-1 text-xs text-muted">
                  This is exactly what the detail screen will show — the cover is stored
                  at the header's own proportions, so the phone has nothing left to crop.
                </p>
              </>
            ) : (
              <>
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <TriangleAlert className="size-4 text-accent" aria-hidden />
                  Not framed yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  The phone will crop this photo to fill the header, and where it crops
                  depends on the handset. Frame it here to decide that yourself.
                </p>
              </>
            )}

            <button
              type="button"
              onClick={() => setCropSource(coverSource.current ?? coverPhoto)}
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-medium transition hover:border-brand/30 hover:text-brand"
            >
              <Crop className="size-4" aria-hidden />
              {isFramedCover(coverPhoto) ? 'Adjust framing' : 'Frame the cover'}
            </button>
          </div>
        </div>
      )}

      {photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((url, index) => {
            const isCover = supportsCover && url === coverPhoto
            return (
              <li
                key={url}
                className={`group relative overflow-hidden rounded-card border-2 bg-white ${
                  isCover ? 'border-accent' : 'border-line'
                }`}
              >
                <img
                  src={toThumbnailUrl(url)}
                  alt=""
                  loading="lazy"
                  className="aspect-4/3 w-full object-cover"
                  // Falls back to the full-size image if a thumbnail is ever
                  // missing — older uploads, or a failed second upload.
                  onError={(event) => {
                    event.currentTarget.src = url
                  }}
                />

                {isCover && (
                  <span className="absolute top-2 left-2 rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium tracking-wide text-white uppercase">
                    Cover
                  </span>
                )}

                <div className="flex items-center justify-between gap-1 border-t border-line px-1.5 py-1.5">
                  <div className="flex items-center gap-0.5">
                    <IconButton
                      label="Move earlier"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                    >
                      <ArrowLeft className="size-3.5" aria-hidden />
                    </IconButton>
                    <IconButton
                      label="Move later"
                      onClick={() => move(index, 1)}
                      disabled={index === photos.length - 1}
                    >
                      <ArrowRight className="size-3.5" aria-hidden />
                    </IconButton>
                  </div>

                  <div className="flex items-center gap-0.5">
                    {supportsCover && (
                      <IconButton
                        label="Frame this photo as the cover"
                        onClick={() => setCropSource(url)}
                      >
                        <Crop className="size-3.5" aria-hidden />
                      </IconButton>
                    )}
                    {supportsCover && (
                      <IconButton
                        label={isCover ? 'This is the cover photo' : 'Set as cover photo'}
                        onClick={() => onCoverChange?.(url)}
                        disabled={isCover}
                        tone={isCover ? 'accent' : 'default'}
                      >
                        <Star
                          className="size-3.5"
                          fill={isCover ? 'currentColor' : 'none'}
                          aria-hidden
                        />
                      </IconButton>
                    )}
                    <IconButton label="Remove photo" onClick={() => remove(url)} tone="danger">
                      <Trash2 className="size-3.5" aria-hidden />
                    </IconButton>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {photos.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          {supportsCover && 'The cover photo is the one shown on the map card. '}
          Removing a photo here deletes it from storage when you save.
        </p>
      )}

      {review && (
        <PhotoReview
          key={review.photo.preview}
          photo={review.photo}
          position={review.position}
          onUpload={(faces) => review.answer(faces)}
          onSkip={() => review.answer(null)}
        />
      )}

      {cropSource && (
        <CoverCropper
          src={cropSource}
          title={title}
          category={category}
          busy={cropBusy}
          onApply={(blob) => void applyCrop(blob)}
          onCancel={() => !cropBusy && setCropSource(null)}
        />
      )}
    </div>
  )
}

function IconButton({
  label,
  onClick,
  disabled = false,
  tone = 'default',
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  tone?: 'default' | 'danger' | 'accent'
  children: React.ReactNode
}) {
  const tones = {
    default: 'text-muted hover:bg-paper hover:text-ink',
    danger: 'text-muted hover:bg-clay/10 hover:text-clay',
    accent: 'text-accent',
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid size-7 place-items-center rounded-md transition disabled:opacity-40 disabled:hover:bg-transparent ${tones[tone]}`}
    >
      {children}
    </button>
  )
}
