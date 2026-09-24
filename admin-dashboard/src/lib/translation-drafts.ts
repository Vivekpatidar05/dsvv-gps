import { createContext, useContext } from 'react'

/**
 * Which Hindi boxes on a form still hold a machine draft nobody has touched.
 *
 * A field that inserts a draft registers it here; editing it — or pressing
 * "Looks right" — counts as reading it, and takes it off the list. When the
 * form is saved with drafts still unread, it asks first, naming them.
 */
export interface DraftTracker {
  /** A machine draft was put in the field `id`, labelled `label`. */
  drafted(id: string, label: string, text: string): void
  /** The field now holds `value`: if that is not the draft, it has been read. */
  changed(id: string, value: string): void
  /** The field was checked, cleared or went away. */
  checked(id: string): void
  /** Labels of the fields still holding an unread draft. */
  unread(): string[]
}

export function createDraftTracker(): DraftTracker {
  const drafts = new Map<string, { label: string; text: string }>()
  return {
    drafted: (id, label, text) => {
      drafts.set(id, { label, text })
    },
    changed: (id, value) => {
      const draft = drafts.get(id)
      if (draft && draft.text !== value) drafts.delete(id)
    },
    checked: (id) => {
      drafts.delete(id)
    },
    unread: () => [...drafts.values()].map((draft) => draft.label),
  }
}

export const DraftTrackerContext = createContext<DraftTracker | null>(null)

/** The form's tracker, or null on a form that does not ask before saving. */
export function useDraftTracker(): DraftTracker | null {
  return useContext(DraftTrackerContext)
}
