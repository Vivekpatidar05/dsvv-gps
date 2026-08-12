import type { ComponentType } from 'react'
import { PanoramaFlat } from './PanoramaFlat'

/**
 * Picks the best 360° viewer the running build can support.
 *
 * The GL viewer needs expo-gl, which is a native module — a development build
 * made before it was added does not contain it, and importing it there throws.
 * Catching that here means an older build keeps working with the flat
 * fallback instead of crashing the detail screen, so the app and the native
 * build can be updated independently.
 *
 * Once everyone is on a build with expo-gl this indirection can go.
 */
let GLViewer: ComponentType<{ url: string }> | null = null

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('expo-gl')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  GLViewer = require('./PanoramaGL').PanoramaGL as ComponentType<{ url: string }>
} catch {
  GLViewer = null
}

export function PanoramaViewer({ url }: { url: string }) {
  if (GLViewer) {
    // Keyed by url so a different panorama gets a fresh GL context rather than
    // reusing one bound to the previous texture.
    return <GLViewer key={url} url={url} />
  }
  return <PanoramaFlat url={url} />
}
