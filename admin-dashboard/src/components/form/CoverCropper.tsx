import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Crop,
  Loader2,
  Maximize,
  RotateCcw,
  Smartphone,
  TriangleAlert,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  COVER_ASPECT,
  COVER_MIN_OUTPUT_WIDTH,
  COVER_OUTPUT_WIDTH,
  COVER_SAFE_INSET,
  fetchBitmap,
} from '@/lib/storage'

const MAX_ZOOM = 4

/** How far one arrow-key press moves the picture, in on-screen pixels. */
const NUDGE = 12
const NUDGE_FAST = 48

/** Width of the phone mock, in CSS pixels. */
const PREVIEW_WIDTH = 220

/** Blur on the backdrop, as a fraction of the frame's width. */
const BLUR_RATIO = 0.024

/** How far the backdrop is drawn past the frame, so its blur has no dark rim. */
const BACKDROP_OVERSCAN = 1.18

/** Beyond this much difference from the header's shape, cropping costs too much. */
const AWKWARD_RATIO = 0.35

/**
 * Fill the frame by cropping, or keep the whole photograph on a backdrop made
 * from itself.
 *
 * Cropping is right for a photograph roughly the shape of the header. It is
 * wrong for one far from it: the widest rectangle of the header's proportion
 * that fits inside a 328 x 130 picture is only 155 pixels across, so cropping
 * such a picture throws away half of its width and almost all of its
 * resolution. The second mode keeps every pixel and fills the rest of the frame
 * with a blurred enlargement of the same picture — what a phone gallery does
 * with an awkwardly shaped photo, and what these photographs actually need.
 */
type Mode = 'fill' | 'whole'

interface CoverCropperProps {
  /** The photo being framed. Must be readable cross-origin — ours are. */
  src: string
  /** Shown in the phone mock so the framing is judged against the real screen. */
  title: string
  category?: string | null
  /** True while the parent is uploading the result. */
  busy?: boolean
  onApply: (blob: Blob) => void
  onCancel: () => void
}

/** The crop rectangle, in the source photograph's own pixels. */
interface Geometry {
  /** Largest rectangle of the cover's proportion that fits inside the photo. */
  maxWidth: number
  maxHeight: number
  /** That rectangle at the current zoom. */
  width: number
  height: number
}

/** Where a picture sits when drawn into a frame of a given width. */
interface Placement {
  width: number
  height: number
  left: number
  top: number
}

/**
 * Frames a photograph to the app's cover shape.
 *
 * In cropping mode the crop rectangle is held in the photograph's own pixels
 * and clamped to stay inside it, so the frame is full at every zoom and every
 * position — the gap this screen exists to make impossible cannot be produced
 * even deliberately. Everything on screen, the editor and the phone mock alike,
 * is that one rectangle drawn at a different size.
 *
 * Panning is pointer-based rather than mouse-based so a trackpad, a touchscreen
 * and a pen all work; two fingers pinch; the arrow keys nudge.
 */
export function CoverCropper({
  src,
  title,
  category = null,
  busy = false,
  onApply,
  onCancel,
}: CoverCropperProps) {
  const frameRef = useRef<HTMLDivElement>(null)

  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [mode, setMode] = useState<Mode>('fill')
  const [zoom, setZoom] = useState(1)
  const [centre, setCentre] = useState({ x: 0, y: 0 })
  const [frameWidth, setFrameWidth] = useState(0)
  const [dragging, setDragging] = useState(false)

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let cancelled = false
    let created: ImageBitmap | null = null
    let url: string | null = null

    setBitmap(null)
    setObjectUrl(null)
    setError(null)
    setZoom(1)

    fetchBitmap(src)
      .then(({ bitmap: loaded, blob }) => {
        if (cancelled) {
          loaded.close()
          return
        }
        created = loaded
        url = URL.createObjectURL(blob)
        setBitmap(loaded)
        setObjectUrl(url)
        setCentre({ x: loaded.width / 2, y: loaded.height / 2 })

        // A picture far from the header's shape loses most of itself to a crop,
        // so it opens in the mode that keeps it. Deciding that here rather than
        // leaving it to be noticed is the difference between a good cover and a
        // 155-pixel one.
        const ratio = loaded.width / loaded.height
        const off = Math.abs(ratio - COVER_ASPECT) / COVER_ASPECT
        setMode(off > AWKWARD_RATIO ? 'whole' : 'fill')
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error
            ? caught.message
            : 'That photo could not be opened for cropping.',
        )
      })

    return () => {
      cancelled = true
      created?.close()
      if (url) URL.revokeObjectURL(url)
    }
  }, [src])

  // ---------------------------------------------------------------------------
  // Geometry
  // ---------------------------------------------------------------------------

  const geometry = useMemo<Geometry | null>(() => {
    if (!bitmap) return null

    // Zoom 1 shows as much of the photograph as the cover's proportion allows.
    const maxWidth = Math.min(bitmap.width, bitmap.height * COVER_ASPECT)
    const maxHeight = maxWidth / COVER_ASPECT

    return { maxWidth, maxHeight, width: maxWidth / zoom, height: maxHeight / zoom }
  }, [bitmap, zoom])

  const clampCentre = useCallback(
    (point: { x: number; y: number }, width: number, height: number, image: ImageBitmap) => ({
      x: Math.min(Math.max(point.x, width / 2), image.width - width / 2),
      y: Math.min(Math.max(point.y, height / 2), image.height - height / 2),
    }),
    [],
  )

  /**
   * Zoom about a point, given as a fraction of the frame. Keeping whatever is
   * under the cursor (or the midpoint of two fingers) still is what makes
   * zooming feel like a camera rather than a slider.
   */
  const zoomAbout = useCallback(
    (next: number, fx = 0.5, fy = 0.5) => {
      if (!bitmap || !geometry) return

      const level = Math.min(MAX_ZOOM, Math.max(1, next))
      const width = geometry.maxWidth / level
      const height = geometry.maxHeight / level

      setZoom(level)
      setCentre((current) => {
        const anchorX = current.x + (fx - 0.5) * geometry.width
        const anchorY = current.y + (fy - 0.5) * geometry.height
        return clampCentre(
          { x: anchorX - (fx - 0.5) * width, y: anchorY - (fy - 0.5) * height },
          width,
          height,
          bitmap,
        )
      })
    },
    [bitmap, geometry, clampCentre],
  )

  const panBy = useCallback(
    (dx: number, dy: number) => {
      if (!bitmap || !geometry || frameWidth === 0) return

      // One screen pixel is this many photograph pixels at the current zoom.
      const perPixel = geometry.width / frameWidth
      setCentre((current) =>
        clampCentre(
          { x: current.x - dx * perPixel, y: current.y - dy * perPixel },
          geometry.width,
          geometry.height,
          bitmap,
        ),
      )
    },
    [bitmap, geometry, frameWidth, clampCentre],
  )

  const reset = useCallback(() => {
    if (!bitmap) return
    setZoom(1)
    setCentre({ x: bitmap.width / 2, y: bitmap.height / 2 })
  }, [bitmap])

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const node = frameRef.current
    if (!node) return

    const observer = new ResizeObserver(([entry]) => {
      setFrameWidth(entry.contentRect.width)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // A native listener because React's wheel handler is passive: preventDefault
  // inside it is ignored and the page scrolls away behind the dialog.
  useEffect(() => {
    const node = frameRef.current
    if (!node || mode !== 'fill') return

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = node.getBoundingClientRect()
      zoomAbout(
        zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12),
        (event.clientX - rect.left) / rect.width,
        (event.clientY - rect.top) / rect.height,
      )
    }

    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [zoom, zoomAbout, mode])

  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!bitmap || mode !== 'fill') return

    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    setDragging(true)

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom }
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId)
    if (!previous) return

    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch.current.distance <= 0) return

      const rect = event.currentTarget.getBoundingClientRect()
      zoomAbout(
        pinch.current.zoom * (distance / pinch.current.distance),
        ((a.x + b.x) / 2 - rect.left) / rect.width,
        ((a.y + b.y) / 2 - rect.top) / rect.height,
      )
      return
    }

    panBy(event.clientX - previous.x, event.clientY - previous.y)
  }

  function endPointer(event: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 0) setDragging(false)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (mode !== 'fill') return

    const step = event.shiftKey ? NUDGE_FAST : NUDGE
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }

    if (moves[event.key]) {
      event.preventDefault()
      panBy(...moves[event.key])
      return
    }
    if (event.key === '+' || event.key === '=') {
      event.preventDefault()
      zoomAbout(zoom * 1.15)
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault()
      zoomAbout(zoom / 1.15)
    } else if (event.key === '0') {
      event.preventDefault()
      reset()
    }
  }

  // Held for as long as the editor is open, and only that long. Kept apart from
  // the key handler below, whose dependencies change on every render — locking
  // and unlocking the page that often would work, but only by accident.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  // Escape closes, matching ConfirmDialog.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  // ---------------------------------------------------------------------------
  // Placement — one set of sums, used by the editor, the mock and the canvas
  // ---------------------------------------------------------------------------

  /** Where the whole photograph sits when the crop is drawn `width` across. */
  const cropPlacement = useCallback(
    (width: number): Placement | null => {
      if (!bitmap || !geometry) return null

      const scale = width / geometry.width
      return {
        width: bitmap.width * scale,
        height: bitmap.height * scale,
        left: -(centre.x - geometry.width / 2) * scale,
        top: -(centre.y - geometry.height / 2) * scale,
      }
    },
    [bitmap, geometry, centre],
  )

  /** The whole photograph, as large as fits inside a frame `width` across. */
  const containPlacement = useCallback(
    (width: number): Placement | null => {
      if (!bitmap) return null

      const height = width / COVER_ASPECT
      const scale = Math.min(width / bitmap.width, height / bitmap.height)
      const drawn = { width: bitmap.width * scale, height: bitmap.height * scale }
      return {
        ...drawn,
        left: (width - drawn.width) / 2,
        top: (height - drawn.height) / 2,
      }
    },
    [bitmap],
  )

  /** The backdrop: the same photograph, over-filling the frame so it can blur. */
  const backdropPlacement = useCallback(
    (width: number): Placement | null => {
      if (!bitmap) return null

      const height = width / COVER_ASPECT
      const scale =
        Math.max(width / bitmap.width, height / bitmap.height) * BACKDROP_OVERSCAN
      const drawn = { width: bitmap.width * scale, height: bitmap.height * scale }
      return {
        ...drawn,
        left: (width - drawn.width) / 2,
        top: (height - drawn.height) / 2,
      }
    },
    [bitmap],
  )

  // ---------------------------------------------------------------------------
  // Output
  // ---------------------------------------------------------------------------

  /**
   * How many of the photograph's own pixels are spread across the width of the
   * header. This, not the size of the file, is what decides whether a cover
   * looks sharp — a crop written at 155 pixels and stretched over a 393-point
   * header is soft however large the file is.
   */
  const sourceDetail = useMemo(() => {
    if (!bitmap || !geometry) return 0
    if (mode === 'fill') return geometry.width

    // The contain scale for a frame one unit wide; its reciprocal is the frame
    // width measured in the photograph's pixels.
    const scale = Math.min(1 / bitmap.width, 1 / COVER_ASPECT / bitmap.height)
    return 1 / scale
  }, [bitmap, geometry, mode])

  /**
   * The whole-photo mode always writes a full-size cover. Its backdrop is a
   * deliberate enlargement, so there is no sense in matching the file to the
   * crop the way the cropping mode does.
   */
  const outputWidth =
    mode === 'whole'
      ? COVER_OUTPUT_WIDTH
      : geometry
        ? Math.max(1, Math.min(COVER_OUTPUT_WIDTH, Math.round(geometry.width)))
        : 0
  const outputHeight = Math.max(1, Math.round(outputWidth / COVER_ASPECT))
  const soft = sourceDetail > 0 && sourceDetail < COVER_MIN_OUTPUT_WIDTH

  function apply() {
    if (!bitmap) return

    const canvas = document.createElement('canvas')
    canvas.width = outputWidth
    canvas.height = outputHeight

    const context = canvas.getContext('2d')
    if (!context) {
      setError('This browser could not open a canvas to crop the picture.')
      return
    }

    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'

    if (mode === 'whole') {
      const backdrop = backdropPlacement(outputWidth)
      const front = containPlacement(outputWidth)
      if (!backdrop || !front) return

      context.filter = `blur(${Math.round(outputWidth * BLUR_RATIO)}px)`
      context.drawImage(bitmap, backdrop.left, backdrop.top, backdrop.width, backdrop.height)
      context.filter = 'none'
      context.drawImage(bitmap, front.left, front.top, front.width, front.height)
    } else {
      if (!geometry) return
      context.drawImage(
        bitmap,
        centre.x - geometry.width / 2,
        centre.y - geometry.height / 2,
        geometry.width,
        geometry.height,
        0,
        0,
        outputWidth,
        outputHeight,
      )
    }

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('The browser could not save the cropped picture.')
          return
        }
        onApply(blob)
      },
      'image/webp',
      0.85,
    )
  }

  const ready = bitmap !== null && objectUrl !== null

  /**
   * The frame's contents at a given width, in either mode.
   *
   * A plain function, deliberately not a component: a component declared inside
   * another one is a new type on every render, so React would unmount and
   * remount these images continually and the picture would blink through every
   * drag.
   */
  function framed(width: number) {
    if (!ready || width <= 0) return null

    if (mode === 'whole') {
      const backdrop = backdropPlacement(width)
      const front = containPlacement(width)
      if (!backdrop || !front) return null

      return (
        <>
          <img
            src={objectUrl}
            alt=""
            draggable={false}
            aria-hidden
            className="absolute max-w-none"
            style={{
              width: backdrop.width,
              height: backdrop.height,
              left: backdrop.left,
              top: backdrop.top,
              filter: `blur(${Math.round(width * BLUR_RATIO)}px)`,
            }}
          />
          <img
            src={objectUrl}
            alt=""
            draggable={false}
            className="absolute max-w-none"
            style={{
              width: front.width,
              height: front.height,
              left: front.left,
              top: front.top,
            }}
          />
        </>
      )
    }

    const placement = cropPlacement(width)
    if (!placement) return null

    return (
      <img
        src={objectUrl}
        alt=""
        draggable={false}
        className="absolute max-w-none"
        style={{
          width: placement.width,
          height: placement.height,
          left: placement.left,
          top: placement.top,
        }}
      />
    )
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 sm:p-6">
      <button
        type="button"
        className="absolute inset-0 bg-ink/50 backdrop-blur-[2px]"
        onClick={() => !busy && onCancel()}
        aria-label="Cancel cropping"
        tabIndex={-1}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cover-cropper-title"
        className="relative max-h-full w-full max-w-4xl overflow-y-auto rounded-panel bg-white shadow-lift"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 id="cover-cropper-title" className="text-lg">
              Frame the cover photo
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              The frame is always full, so the photo can never leave a gap in the app.
              The photograph itself is not changed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !busy && onCancel()}
            aria-label="Close"
            className="-mr-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-paper hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        {error ? (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-xl bg-clay/10 text-clay">
              <TriangleAlert className="size-5" aria-hidden />
            </span>
            <p className="mt-3 text-sm font-medium">This photo could not be opened</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted">{error}</p>
          </div>
        ) : (
          <div className="grid gap-6 px-5 py-5 lg:grid-cols-[1fr_auto]">
            {/* ---------------------------------------------------------- editor */}
            <div className="min-w-0">
              <div
                role="radiogroup"
                aria-label="How the photo fills the header"
                className="mb-3 inline-flex rounded-xl border border-line p-1"
              >
                <ModeButton
                  active={mode === 'fill'}
                  onClick={() => setMode('fill')}
                  icon={<Crop className="size-3.5" aria-hidden />}
                  label="Fill by cropping"
                />
                <ModeButton
                  active={mode === 'whole'}
                  onClick={() => setMode('whole')}
                  icon={<Maximize className="size-3.5" aria-hidden />}
                  label="Keep the whole photo"
                />
              </div>

              <div
                ref={frameRef}
                role="application"
                aria-label="Cover photo framing area. Arrow keys move the photo, plus and minus zoom."
                tabIndex={0}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endPointer}
                onPointerCancel={endPointer}
                onKeyDown={handleKeyDown}
                className={`relative w-full touch-none overflow-hidden rounded-card bg-ink select-none ${
                  ready && mode === 'fill' ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
                style={{ aspectRatio: `${COVER_ASPECT}` }}
              >
                {framed(frameWidth)}

                {!ready && (
                  <span className="absolute inset-0 grid place-items-center text-white/70">
                    <Loader2 className="size-6 animate-spin" aria-hidden />
                  </span>
                )}

                {/* Thirds, only while the photo is being moved — a permanent grid
                    over every cover just makes the picture harder to judge. */}
                {dragging && mode === 'fill' && (
                  <div className="pointer-events-none absolute inset-0" aria-hidden>
                    <div className="absolute top-0 bottom-0 left-1/3 w-px bg-white/25" />
                    <div className="absolute top-0 bottom-0 left-2/3 w-px bg-white/25" />
                    <div className="absolute top-1/3 right-0 left-0 h-px bg-white/25" />
                    <div className="absolute top-2/3 right-0 left-0 h-px bg-white/25" />
                  </div>
                )}

                {/* Phones are not all the same width, so the outermost few per
                    cent of this frame is trimmed on some of them. In the other
                    mode the backdrop absorbs that, so the guide would mislead. */}
                {ready && mode === 'fill' && (
                  <div
                    className="pointer-events-none absolute rounded-sm border border-dashed border-white/45"
                    aria-hidden
                    style={{ inset: `${COVER_SAFE_INSET * 100}%` }}
                  />
                )}
              </div>

              <p className="mt-2 text-xs text-muted">
                {mode === 'fill'
                  ? 'Drag to move, scroll or pinch to zoom. Keep the subject inside the dashed guide — narrower and wider phones trim a little from the edges.'
                  : 'The whole photograph is kept, and the rest of the header is filled with a blurred enlargement of it. Nothing is cut off.'}
              </p>

              {mode === 'fill' && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => zoomAbout(zoom / 1.2)}
                    disabled={!ready || zoom <= 1}
                    aria-label="Zoom out"
                    className="grid size-9 shrink-0 place-items-center rounded-lg border border-line text-muted transition hover:bg-paper hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <ZoomOut className="size-4" aria-hidden />
                  </button>

                  <input
                    type="range"
                    min={1}
                    max={MAX_ZOOM}
                    step={0.01}
                    value={zoom}
                    disabled={!ready}
                    aria-label="Zoom"
                    onChange={(event) => zoomAbout(Number(event.target.value))}
                    className="h-1.5 min-w-40 flex-1 cursor-pointer appearance-none rounded-full bg-line accent-indigo disabled:opacity-40"
                  />

                  <button
                    type="button"
                    onClick={() => zoomAbout(zoom * 1.2)}
                    disabled={!ready || zoom >= MAX_ZOOM}
                    aria-label="Zoom in"
                    className="grid size-9 shrink-0 place-items-center rounded-lg border border-line text-muted transition hover:bg-paper hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <ZoomIn className="size-4" aria-hidden />
                  </button>

                  <button
                    type="button"
                    onClick={reset}
                    disabled={!ready}
                    className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-medium text-muted transition hover:bg-paper hover:text-ink disabled:opacity-40"
                  >
                    <RotateCcw className="size-3.5" aria-hidden />
                    Recentre
                  </button>
                </div>
              )}

              {ready && (
                <p className="mt-3 text-xs text-muted">
                  Saves at {outputWidth} × {outputHeight} pixels.
                  {soft && (
                    <span className="ml-1 font-medium text-clay">
                      Only about {Math.round(sourceDetail)} pixels of the photograph are
                      spread across the header, so this cover will look soft. The
                      photograph is too small — a sharper one is the only real fix.
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* --------------------------------------------------------- preview */}
            <div className="lg:w-[220px]">
              <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted uppercase">
                <Smartphone className="size-3.5" aria-hidden />
                On the phone
              </p>

              <div
                className="mt-2 overflow-hidden rounded-[26px] border-4 border-ink bg-paper"
                style={{ width: PREVIEW_WIDTH + 8 }}
                aria-hidden
              >
                <div
                  className="relative overflow-hidden bg-ink"
                  style={{ width: PREVIEW_WIDTH, height: PREVIEW_WIDTH / COVER_ASPECT }}
                >
                  {framed(PREVIEW_WIDTH)}

                  {/* The app's own scrim, so a bright sky is judged with the
                      darkening that will actually be over it. */}
                  <div
                    className="absolute right-0 bottom-0 left-0 h-20"
                    style={{
                      backgroundImage:
                        'linear-gradient(to bottom, rgba(23,20,50,0), rgba(23,20,50,0.55))',
                    }}
                  />

                  <div className="absolute inset-x-3 top-3 flex justify-between">
                    <span className="size-6 rounded-full bg-white/25 backdrop-blur-sm" />
                    <span className="size-6 rounded-full bg-white/25 backdrop-blur-sm" />
                  </div>

                  <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1">
                    <span className="h-1 w-3 rounded-full bg-white" />
                    <span className="size-1 rounded-full bg-white/45" />
                  </div>
                </div>

                <div className="-mt-3 rounded-t-2xl bg-white px-3 pt-3 pb-4">
                  {category && (
                    <span className="inline-block rounded-full bg-saffron-lt px-2 py-0.5 text-[10px] font-medium text-saffron capitalize">
                      {category.replace(/[-_]/g, ' ')}
                    </span>
                  )}
                  <p className="mt-1.5 font-heading text-[15px] leading-tight font-semibold text-ink">
                    {title || 'Building name'}
                  </p>
                  <div className="mt-2 flex gap-1.5">
                    <span className="h-4 w-20 rounded-full bg-paper" />
                    <span className="h-4 w-16 rounded-full bg-paper" />
                  </div>
                </div>
              </div>

              <p className="mt-2 text-xs text-muted">
                This is the detail screen's header at actual proportions.
              </p>
            </div>
          </div>
        )}

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted sm:max-w-xs">
            Saved as the cover only. This photograph stays in the gallery exactly as it
            is.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium transition hover:bg-paper disabled:opacity-55"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={apply}
              disabled={busy || !ready}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-2 disabled:opacity-55"
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Check className="size-4" aria-hidden />
              )}
              {busy ? 'Saving…' : 'Use this framing'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
        active ? 'bg-indigo text-white' : 'text-muted hover:text-ink'
      }`}
    >
      {icon}
      {label}
    </button>
  )
}
