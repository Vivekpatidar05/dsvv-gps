import { useId } from 'react'
import { INPUT_CLASSES } from './Field'
import { HindiDraft } from './HindiDraft'

/**
 * One value in both languages, side by side.
 *
 * Side by side rather than behind a tab, because the two are written together
 * and the Hindi is nearly always a translation of the English sitting next to
 * it. It also makes the gap visible: an empty right-hand box is the only signal
 * anyone gets that a building is still half translated.
 *
 * The app falls back to English wherever the Hindi is blank, so leaving one
 * empty is a perfectly good state rather than a broken one — which is why this
 * never marks the Hindi side as required.
 */
export function BilingualField({
  label,
  hint,
  error,
  required,
  english,
  hindi,
  onEnglishChange,
  onHindiChange,
  placeholder,
  placeholderHindi,
  maxLength,
  rows,
  listId,
  layout = 'side',
}: {
  label: string
  hint?: string
  error?: string
  required?: boolean
  english: string
  hindi: string
  onEnglishChange: (value: string) => void
  onHindiChange: (value: string) => void
  placeholder?: string
  placeholderHindi?: string
  maxLength?: number
  /** Set to render a textarea of this many rows instead of a single line. */
  rows?: number
  /**
   * A <datalist> id for the English box. Only the English one: the suggestions
   * are written in English, and offering them under a Hindi label would invite
   * exactly the mixed-language value this whole field exists to avoid.
   */
  listId?: string
  /**
   * 'stacked' puts the Hindi under the English instead of beside it — for a
   * field that already sits inside a two-column grid, where a second split
   * would leave four boxes across and none of them wide enough to read.
   */
  layout?: 'side' | 'stacked'
}) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ')

  return (
    <div>
      <span className="block text-sm font-medium">
        {label}
        {required && (
          <span className="ml-1 text-clay" aria-hidden>
            *
          </span>
        )}
      </span>

      {hint && (
        <p id={hintId} className="mt-0.5 text-xs text-muted">
          {hint}
        </p>
      )}

      <div
        className={`mt-1.5 grid gap-3 ${layout === 'side' ? 'sm:grid-cols-2' : ''}`}
      >
        <div>
          <label
            htmlFor={`${id}-en`}
            className="mb-1 block text-xs font-medium tracking-wide text-muted uppercase"
          >
            English
          </label>
          {rows ? (
            <textarea
              id={`${id}-en`}
              rows={rows}
              value={english}
              aria-describedby={describedBy || undefined}
              onChange={(event) => onEnglishChange(event.target.value)}
              placeholder={placeholder}
              maxLength={maxLength}
              className={INPUT_CLASSES}
            />
          ) : (
            <input
              id={`${id}-en`}
              type="text"
              list={listId}
              value={english}
              aria-describedby={describedBy || undefined}
              onChange={(event) => onEnglishChange(event.target.value)}
              placeholder={placeholder}
              maxLength={maxLength}
              className={INPUT_CLASSES}
            />
          )}
        </div>

        <div>
          <label
            htmlFor={`${id}-hi`}
            className="mb-1 block text-xs font-medium tracking-wide text-muted uppercase"
          >
            हिन्दी
          </label>
          {rows ? (
            <textarea
              id={`${id}-hi`}
              rows={rows}
              lang="hi"
              value={hindi}
              onChange={(event) => onHindiChange(event.target.value)}
              placeholder={placeholderHindi}
              maxLength={maxLength}
              className={INPUT_CLASSES}
            />
          ) : (
            <input
              id={`${id}-hi`}
              type="text"
              lang="hi"
              value={hindi}
              onChange={(event) => onHindiChange(event.target.value)}
              placeholder={placeholderHindi}
              maxLength={maxLength}
              className={INPUT_CLASSES}
            />
          )}
          <HindiDraft label={label} english={english} hindi={hindi} onHindiChange={onHindiChange} />
        </div>
      </div>

      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-clay">
          {error}
        </p>
      )}
    </div>
  )
}
