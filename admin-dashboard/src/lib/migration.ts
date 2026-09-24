import { supabase } from './supabase'

/**
 * Whether migration 0007 (supabase/migrations/0007_campus_intelligence.sql)
 * has been run on this project.
 *
 * Migrations are run by hand in the Supabase SQL Editor, so for a while the
 * dashboard can be newer than the database. Rather than let a save fail with
 * "column buildings.outline does not exist", each feature that needs 0007
 * asks first and, until it is there, explains the one step that turns it on.
 * Everything that existed before keeps working either way.
 */

/** PostgREST and Postgres codes for "that table / column / function is not there". */
const MISSING_CODES = new Set(['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42703', '42883'])

export function isMissingSchema(error: { code?: string; message: string }): boolean {
  return (
    MISSING_CODES.has(error.code ?? '') ||
    /does not exist|could not find the (table|function|.*column)/i.test(error.message)
  )
}

let probe: Promise<boolean> | null = null

/**
 * One question per page load. The migration adds its tables and columns in a
 * single transaction, so one new table and one new column stand for the rest.
 */
export function hasCampusIntelligence(): Promise<boolean> {
  if (!probe) {
    const attempt = (async () => {
      const [plans, outline] = await Promise.all([
        supabase.from('floor_plans').select('id').limit(1),
        supabase.from('buildings').select('outline').limit(1),
      ])
      for (const result of [plans, outline]) {
        if (!result.error) continue
        if (isMissingSchema(result.error)) return false
        throw new Error(result.error.message)
      }
      return true
    })()
    probe = attempt
    // A probe that failed on the network proves nothing; ask again next time.
    attempt.catch(() => {
      if (probe === attempt) probe = null
    })
  }
  return probe
}
