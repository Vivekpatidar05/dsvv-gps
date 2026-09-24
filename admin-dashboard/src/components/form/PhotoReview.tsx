import { useEffect, useRef, useState } from 'react'
import { CloudUpload, ScanFace, SkipForward, TriangleAlert } from 'lucide-react'
import { blurArea, type Box } from '@/lib/face-blur'
import type { PreparedPhoto } from '@/lib/photo-prep'

interface Marked {
  box: Box
  /** Blurred on upload. Off for a box that is not really a face. */
  on: boolean
}

/** A box drawn by hand is at least this big, in the picture's pixels. */
const MIN_DRAWN = 8

/**
 * One photo, before it is uploaded: what the checks found, and the faces
 * that will be blurred. Each face shows blurred already (a live preview);
 * click one that is not a face to leave it alone, or drag across any face
 * the finder missed.
 */
export function PhotoReview({
  photo,
  position,
  onUpload,
  onSkip,
}: {
  photo: PreparedPhoto
  /** "Photo 2 of 5". */
  position: string
  /** Upload, blurring these faces. */
  onUpload: (faces: Box[]) => void
  onSkip: () => void
}) {
  const [marked, setMarked] = useState<Marked[]>(() => photo.faces.map((box) => ({ box, on: true })))
  const [dragging, setDragging] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const uploadRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    uploadRef.current?.focus()
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onSkip()
    }
    document.addEventListener('keydown', handleKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onSkip])

  /** Pointer position in the picture's own pixels. */
  function pictureAt(event: React.PointerEvent): { x: number; y: number } {
    const rect = surfaceRef.current!.getBoundingClientRect()
    return {
      x: Math.min(photo.width, Math.max(0, ((event.clientX - rect.left) / rect.width) * photo.width)),
      y: Math.min(photo.height, Math.max(0, ((event.clientY - rect.top) / rect.height) * photo.height)),
    }
  }

  const blurred = marked.filter((entry) => entry.on)
  const percent = (value: number, of: number) => `${(value / of) * 100}%`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/60 backdrop-blur-[2px]" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-review-title"
        className="relative flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-panel bg-white shadow-lift"
      >
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 id="photo-review-title" className="flex items-center gap-2 text-lg">
              <ScanFace className="size-5 text-accent" aria-hidden />
              Check this photo before it goes up
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {position} · {photo.file.name}
            </p>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {(photo.quality.warnings.length > 0 || photo.faceCheck === 'unavailable') && (
            <ul className="mb-4 space-y-1.5">
              {photo.quality.warnings.map((warning) => (
                <li key={warning} className="flex items-start gap-2 rounded-xl bg-accent-lt px-3 py-2 text-sm">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                  {warning}
                </li>
              ))}
              {photo.faceCheck === 'unavailable' && (
                <li className="flex items-start gap-2 rounded-xl bg-clay/8 px-3 py-2 text-sm text-clay">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Faces could not be looked for automatically in this browser. Look yourself, and
                  drag a box over any face to blur it.
                </li>
              )}
            </ul>
          )}

          <p className="mb-2 text-sm text-muted">
            {marked.length > 0
              ? 'Faces found are blurred. Click one that is not a face to leave it; drag across any face that was missed.'
              : 'No faces found. Drag across any face you can see to blur it.'}
          </p>

          <div className="flex justify-center">
            <div
              ref={surfaceRef}
              className="relative inline-block cursor-crosshair touch-none select-none"
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.currentTarget.setPointerCapture(event.pointerId)
                const at = pictureAt(event)
                setDragging({ x0: at.x, y0: at.y, x1: at.x, y1: at.y })
              }}
              onPointerMove={(event) => {
                if (!dragging) return
                const at = pictureAt(event)
                setDragging({ ...dragging, x1: at.x, y1: at.y })
              }}
              onPointerUp={() => {
                if (!dragging) return
                const w = Math.abs(dragging.x1 - dragging.x0)
                const h = Math.abs(dragging.y1 - dragging.y0)
                if (w >= MIN_DRAWN && h >= MIN_DRAWN) {
                  // A drawn box is the whole area to blur, but blurArea widens
                  // a detector's tight box (rx = 0.72 w, ry = 0.9 h, centre
                  // at 0.45 h). This is the box whose blur area is exactly
                  // the ellipse inside what was drawn.
                  const box = {
                    x: Math.min(dragging.x0, dragging.x1) + w * (0.5 - 0.5 / 1.44),
                    y: Math.min(dragging.y0, dragging.y1) + h * 0.25,
                    w: w / 1.44,
                    h: h / 1.8,
                    score: 1,
                  }
                  setMarked((current) => [...current, { box, on: true }])
                }
                setDragging(null)
              }}
            >
              <img
                src={photo.preview}
                alt=""
                draggable={false}
                className="block max-h-[58vh] w-auto max-w-full"
                style={{ imageOrientation: 'from-image' }}
              />
              {marked.map((entry, index) => {
                const area = blurArea(entry.box)
                return (
                  <button
                    key={index}
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() =>
                      setMarked((current) =>
                        current.map((other, at) => (at === index ? { ...other, on: !other.on } : other)),
                      )
                    }
                    aria-label={entry.on ? 'Blurred face — click if it is not a face' : 'Left as it is — click to blur'}
                    title={entry.on ? 'Blurred — click to leave it' : 'Not blurred — click to blur'}
                    className={`absolute rounded-full ${
                      entry.on
                        ? 'border-2 border-white/90 backdrop-blur-md'
                        : 'border-2 border-dashed border-white/80 bg-transparent'
                    }`}
                    style={{
                      left: percent(area.cx - area.rx, photo.width),
                      top: percent(area.cy - area.ry, photo.height),
                      width: percent(2 * area.rx, photo.width),
                      height: percent(2 * area.ry, photo.height),
                    }}
                  />
                )
              })}
              {dragging && (
                <div
                  className="pointer-events-none absolute border-2 border-accent bg-accent/15"
                  style={{
                    left: percent(Math.min(dragging.x0, dragging.x1), photo.width),
                    top: percent(Math.min(dragging.y0, dragging.y1), photo.height),
                    width: percent(Math.abs(dragging.x1 - dragging.x0), photo.width),
                    height: percent(Math.abs(dragging.y1 - dragging.y0), photo.height),
                  }}
                />
              )}
            </div>
          </div>
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onSkip}
            className="flex items-center justify-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium transition hover:bg-paper"
          >
            <SkipForward className="size-4" aria-hidden />
            Don’t upload this one
          </button>
          <button
            ref={uploadRef}
            type="button"
            onClick={() => onUpload(blurred.map((entry) => entry.box))}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2"
          >
            <CloudUpload className="size-4" aria-hidden />
            {blurred.length === 0
              ? 'Upload'
              : `Upload with ${blurred.length} ${blurred.length === 1 ? 'face' : 'faces'} blurred`}
          </button>
        </footer>
      </div>
    </div>
  )
}
