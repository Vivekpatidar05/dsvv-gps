import { LogoMark } from './Logo'

/**
 * Shown for the fraction of a second while we check storage for an existing
 * session, and while the app chunk loads.
 *
 * A branded pulse rather than a spinner: the house rule is skeletons over
 * spinners, and a skeleton makes no sense for a whole-page auth check where
 * there is no layout yet to outline.
 */
export function Splash({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4">
        <span className="animate-pulse">
          <LogoMark size="lg" />
        </span>
        <span className="sr-only">{label}</span>
      </div>
    </div>
  )
}
