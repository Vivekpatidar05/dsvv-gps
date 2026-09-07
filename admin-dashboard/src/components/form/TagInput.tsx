import { useState } from 'react'
import { X } from 'lucide-react'
import { INPUT_CLASSES } from './Field'

/**
 * A list of short free-text entries — departments, alternative names.
 *
 * Enter or a comma commits the entry, and Backspace in an empty box takes the
 * last one back. Both are what anyone who has used a tag field expects, and
 * between them they mean the mouse is never needed.
 *
 * Entries are compared case-insensitively when deduplicating but stored as
 * typed, because "Computer Science" is how it should appear in the app.
 */
export function TagInput({
  id,
  values,
  onChange,
  placeholder,
  describedBy,
}: {
  id?: string
  values: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  describedBy?: string
}) {
  const [draft, setDraft] = useState('')

  function commit(text: string) {
    const entry = text.trim()
    if (entry === '') return

    const taken = values.some((one) => one.toLowerCase() === entry.toLowerCase())
    if (!taken) onChange([...values, entry])
    setDraft('')
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      // Enter would otherwise submit the whole form.
      event.preventDefault()
      commit(draft)
      return
    }
    if (event.key === 'Backspace' && draft === '' && values.length > 0) {
      onChange(values.slice(0, -1))
    }
  }

  return (
    <div>
      {values.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {values.map((value, index) => (
            <li
              key={`${value}-${index}`}
              className="flex items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1 text-sm"
            >
              {value}
              <button
                type="button"
                onClick={() => onChange(values.filter((_, at) => at !== index))}
                aria-label={`Remove ${value}`}
                className="grid size-4 place-items-center rounded text-muted transition hover:text-clay"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        id={id}
        type="text"
        value={draft}
        placeholder={placeholder}
        aria-describedby={describedBy}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        // Whatever is half-typed when focus leaves is what was meant; losing it
        // silently is the classic way a tag field eats someone's work.
        onBlur={() => commit(draft)}
        className={INPUT_CLASSES}
      />
    </div>
  )
}
