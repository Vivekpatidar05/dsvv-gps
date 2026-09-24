import { DatabaseZap } from 'lucide-react'

/**
 * Shown in place of a feature that needs migration 0007 when the database
 * has not had it yet. Written for whoever runs the Supabase project, which
 * is not necessarily the person looking at this page — so it names the file
 * and the exact place to paste it.
 */
export function MigrationNotice({
  feature,
  compact = false,
}: {
  /** What turns on, in the reader's words: "building shapes", "indoor maps". */
  feature: string
  compact?: boolean
}) {
  return (
    <div
      role="note"
      className={`flex items-start gap-2.5 rounded-card border border-accent/25 bg-accent-lt text-sm ${
        compact ? 'px-3.5 py-3' : 'px-4 py-3.5'
      }`}
    >
      <DatabaseZap className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">One database update turns on {feature}</p>
        <p className="mt-0.5 text-muted">
          In Supabase, open <span className="font-medium text-ink">SQL Editor</span>, paste the
          whole of{' '}
          <code className="font-mono text-xs break-all">
            supabase/migrations/0007_campus_intelligence.sql
          </code>{' '}
          and press <span className="font-medium text-ink">Run</span>, then reload this page.
          It only adds new tables and columns — nothing already saved is changed.
        </p>
      </div>
    </div>
  )
}
