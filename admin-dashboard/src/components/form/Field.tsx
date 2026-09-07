import { useId } from 'react'
import type { ReactNode } from 'react'

export const INPUT_CLASSES =
  'w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm outline-none transition ' +
  'placeholder:text-muted/70 focus:border-indigo focus:ring-4 focus:ring-indigo/10 ' +
  'disabled:cursor-not-allowed disabled:bg-paper'

interface FieldProps {
  label: string
  /** Rendered under the label — say what the field is for, not what it is. */
  hint?: string
  error?: string
  required?: boolean
  children: (props: { id: string; 'aria-describedby'?: string }) => ReactNode
}

/**
 * Label, hint, error and the wiring between them. Taking children as a
 * function hands down the generated id so every control is correctly labelled
 * without callers inventing their own ids.
 */
export function Field({ label, hint, error, required, children }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`

  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
        {required && (
          <span className="ml-1 text-clay" aria-hidden>
            *
          </span>
        )}
      </label>

      {hint && (
        <p id={hintId} className="mt-0.5 text-xs text-muted">
          {hint}
        </p>
      )}

      <div className="mt-1.5">{children({ id, 'aria-describedby': describedBy || undefined })}</div>

      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-clay">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * A group of controls that share one label — tick-boxes, radios, a repeating
 * list.
 *
 * `Field` is the wrong tool for these: it renders a `<label for>` pointing at a
 * single id, and a label aimed at a group of ten checkboxes points at nothing.
 * A fieldset and legend say the same thing in the way assistive technology
 * already understands.
 */
export function FieldSet({
  legend,
  hint,
  children,
}: {
  legend: string
  hint?: string
  children: ReactNode
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium">{legend}</legend>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      <div className="mt-2">{children}</div>
    </fieldset>
  )
}

/** Groups related fields under a heading, so the form is scannable. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-card bg-white p-5 shadow-soft sm:p-6">
      <h2 className="text-base">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  )
}
