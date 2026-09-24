import type { FaceDetector } from '@mediapipe/tasks-vision'
import simdLoader from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import simdBinary from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import plainLoader from '@mediapipe/tasks-vision/vision_wasm_nosimd_internal.js?url'
import plainBinary from '@mediapipe/tasks-vision/vision_wasm_nosimd_internal.wasm?url'
import modelUrl from '@/assets/models/blaze_face_short_range.tflite?url'
import type { Box, TileDetector } from './face-blur'

/**
 * The face detector: Google's BlazeFace (short range) run by MediaPipe in
 * the browser, as WebAssembly.
 *
 * Everything it needs ships with the dashboard itself — the engine from the
 * @mediapipe/tasks-vision package, the 230 KB model from src/assets/models —
 * because the site's security policy allows no scripts from anywhere else.
 * The engine is about 11 MB, so it is fetched only the first time a photo is
 * checked, then cached by the browser. WebAssembly needs 'wasm-unsafe-eval'
 * in that policy (vercel.json); it permits compiling WebAssembly and nothing
 * else — JavaScript eval stays forbidden.
 *
 * The model and engine are Apache-2.0 licensed.
 */

/** BlazeFace short range looks at this many pixels square. */
const INPUT = 128

let loading: Promise<FaceDetector> | null = null

export function loadFaceDetector(): Promise<FaceDetector> {
  if (!loading) {
    const attempt = (async () => {
      const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const simd = await FilesetResolver.isSimdSupported()
      return FaceDetector.createFromOptions(
        simd
          ? { wasmLoaderPath: simdLoader, wasmBinaryPath: simdBinary }
          : { wasmLoaderPath: plainLoader, wasmBinaryPath: plainBinary },
        {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
          runningMode: 'IMAGE',
          minDetectionConfidence: 0.45,
        },
      )
    })()
    loading = attempt
    // A failed load (offline, an old browser) can be tried again later.
    attempt.catch(() => {
      if (loading === attempt) loading = null
    })
  }
  return loading
}

/**
 * A TileDetector (see face-blur.ts) over `source`: each tile is scaled to
 * the model's 128 × 128, looked at, and the faces mapped back. Every few
 * tiles it yields to the browser, so the page stays responsive during the
 * few seconds a large photo takes.
 */
export function tileDetectorFor(detector: FaceDetector, source: CanvasImageSource): TileDetector {
  const canvas = document.createElement('canvas')
  canvas.width = INPUT
  canvas.height = INPUT
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('This browser cannot prepare photos for the face check.')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  let looked = 0

  return async (tile) => {
    context.clearRect(0, 0, INPUT, INPUT)
    context.drawImage(source, tile.x, tile.y, tile.size, tile.size, 0, 0, INPUT, INPUT)
    const result = detector.detect(canvas)
    looked += 1
    if (looked % 12 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    const scale = tile.size / INPUT
    const boxes: Box[] = []
    for (const detection of result.detections) {
      const box = detection.boundingBox
      if (!box) continue
      boxes.push({
        x: tile.x + box.originX * scale,
        y: tile.y + box.originY * scale,
        w: box.width * scale,
        h: box.height * scale,
        score: detection.categories[0]?.score ?? 0,
      })
    }
    return boxes
  }
}
