import { useState } from 'react'
import { Info, Square, Volume2 } from 'lucide-react'
import { useSpeechPreview } from '@/hooks/useSpeechPreview'
import { HindiDraft } from './HindiDraft'

export type DescriptionLang = 'en' | 'hi'

const TABS: { key: DescriptionLang; label: string; lang: string; hint: string }[] = [
  { key: 'en', label: 'English', lang: 'en-IN', hint: 'Spoken by the audio guide by default.' },
  { key: 'hi', label: 'हिन्दी', lang: 'hi-IN', hint: 'Hindi narration script.' },
]

interface DescriptionTabsProps {
  values: Record<DescriptionLang, string>
  onChange: (key: DescriptionLang, value: string) => void
}

/**
 * Both narration scripts, with a preview button so the admin hears how
 * the audio guide will sound before saving — catching abbreviations and
 * transliterations that read fine but speak badly.
 */
export function DescriptionTabs({ values, onChange }: DescriptionTabsProps) {
  const [active, setActive] = useState<DescriptionLang>('en')
  const { supported, speak, stop, speakingLang, hasVoiceFor } = useSpeechPreview()

  const tab = TABS.find((entry) => entry.key === active)!
  const text = values[active]
  const isSpeaking = speakingLang === tab.lang
  const voiceMissing = supported && !hasVoiceFor(tab.lang)

  return (
    <div>
      <div className="flex flex-wrap gap-1 rounded-xl bg-paper p-1">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActive(key)}
            aria-pressed={active === key}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active === key ? 'bg-white text-ink shadow-soft' : 'text-muted hover:text-ink'
            }`}
          >
            {label}
            {values[key].trim() !== '' && (
              <span
                className="ml-1.5 inline-block size-1.5 rounded-full bg-teal align-middle"
                aria-label="has content"
              />
            )}
          </button>
        ))}
      </div>

      <textarea
        value={text}
        onChange={(event) => onChange(active, event.target.value)}
        rows={7}
        placeholder={`${tab.hint} This is read aloud, so write it the way you would say it.`}
        className="mt-3 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/10"
      />
      <HindiDraft
        label="Hindi narration"
        english={values.en}
        hindi={values.hi}
        onHindiChange={(value) => onChange('hi', value)}
        hidden={active !== 'hi'}
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted">
          {text.trim().length} characters
          {text.trim().length > 0 && ` · about ${Math.ceil(text.trim().split(/\s+/).length / 150)} min spoken`}
        </span>

        {supported && (
          <button
            type="button"
            onClick={() => (isSpeaking ? stop() : speak(text, tab.lang))}
            disabled={text.trim() === ''}
            className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium transition hover:border-brand/30 hover:text-brand disabled:opacity-50 disabled:hover:border-line disabled:hover:text-ink"
          >
            {isSpeaking ? (
              <>
                <Square className="size-3.5" fill="currentColor" aria-hidden />
                Stop
              </>
            ) : (
              <>
                <Volume2 className="size-4" aria-hidden />
                Preview audio
              </>
            )}
          </button>
        )}
      </div>

      {voiceMissing && text.trim() !== '' && (
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-accent-lt px-3 py-2 text-xs text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
          <span>
            This computer has no {tab.label} voice installed, so the preview will fall back to
            another accent. Visitors’ phones may still have one — Android ships Hindi
            widely, though not on every device.
          </span>
        </p>
      )}
    </div>
  )
}
