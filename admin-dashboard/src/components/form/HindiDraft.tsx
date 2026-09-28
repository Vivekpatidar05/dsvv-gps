import { useEffect, useId, useRef, useState } from 'react'
import { Check, ExternalLink, Languages, Loader2, Sparkles } from 'lucide-react'
import { draftHindi, googleTranslateLink, type TranslateEngine } from '@/lib/translate'
import { useDraftTracker } from '@/lib/translation-drafts'

const ENGINE_WORDS: Record<TranslateEngine, string> = {
  browser: 'your browser’s translator',
  mymemory: 'MyMemory',
}

/**
 * "Draft from English" beside a Hindi box, and the note that marks a machine
 * draft until someone has read it.
 *
 * The draft goes into the box like typed text, to be corrected in place.
 * While the box still holds it word for word, it is flagged here and counted
 * by the form (see translation-drafts.ts), which asks before saving it.
 */
export function HindiDraft({
  label,
  english,
  hindi,
  onHindiChange,
  hidden = false,
}: {
  /** The field's name, for the form's "unread drafts" question. */
  label: string
  english: string
  hindi: string
  onHindiChange: (value: string) => void
  /**
   * Renders nothing while keeping track: behind a tab, a draft must stay
   * counted as unread rather than be forgotten when the tab changes.
   */
  hidden?: boolean
}) {
  const fieldId = useId()
  const tracker = useDraftTracker()
  const [drafting, setDrafting] = useState(false)
  const [draft, setDraft] = useState<{ text: string; engine: TranslateEngine } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  // What the box holds now, read when a draft arrives: a translator can take
  // seconds, and someone who started typing meanwhile keeps what they typed.
  const hindiRef = useRef(hindi)
  hindiRef.current = hindi

  // Edited away from the draft: it has been read.
  useEffect(() => {
    if (draft && hindi !== draft.text) {
      tracker?.changed(fieldId, hindi)
      setDraft(null)
    }
  }, [hindi, draft, tracker, fieldId])

  // A field that goes away takes its draft with it.
  useEffect(() => () => tracker?.checked(fieldId), [tracker, fieldId])

  async function makeDraft() {
    setDrafting(true)
    setFailed(null)
    try {
      const result = await draftHindi(english)
      if (hindiRef.current.trim() !== '') return
      onHindiChange(result.text)
      setDraft(result)
      tracker?.drafted(fieldId, label, result.text)
    } catch (caught) {
      setFailed(caught instanceof Error ? caught.message : 'No translator answered.')
    } finally {
      setDrafting(false)
    }
  }

  const unread = draft !== null && hindi === draft.text

  if (hidden) return null

  if (unread) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-accent-lt px-2.5 py-1.5 text-xs">
        <Sparkles className="size-3.5 shrink-0 text-accent" aria-hidden />
        <span className="text-ink">Machine draft by {ENGINE_WORDS[draft.engine]} — read it through and correct it.</span>
        <button
          type="button"
          onClick={() => {
            tracker?.checked(fieldId)
            setDraft(null)
          }}
          className="ml-auto flex items-center gap-1 font-medium text-brand underline-offset-2 hover:underline"
        >
          <Check className="size-3.5" aria-hidden />
          Looks right
        </button>
      </div>
    )
  }

  if (hindi.trim() !== '' || english.trim() === '') return null

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <button
        type="button"
        onClick={() => void makeDraft()}
        disabled={drafting}
        className="flex items-center gap-1.5 font-medium text-brand underline-offset-2 hover:underline disabled:opacity-60"
      >
        {drafting ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Languages className="size-3.5" aria-hidden />}
        {drafting ? 'Drafting…' : 'Draft Hindi from the English'}
      </button>
      {failed && (
        <span role="alert" className="text-clay">
          {failed}{' '}
          <a
            href={googleTranslateLink(english)}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-0.5 font-medium underline"
          >
            Try Google Translate
            <ExternalLink className="size-3" aria-hidden />
          </a>
        </span>
      )}
    </div>
  )
}
