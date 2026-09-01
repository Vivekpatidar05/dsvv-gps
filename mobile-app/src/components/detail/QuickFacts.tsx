import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useThemedStyles } from '@/lib/ThemeContext'

/**
 * Whether a place is open right now, phrased the way a visitor at the door
 * needs it: not the full timetable but the next thing that happens to it.
 *
 * Returns the relevant clock time — closing time while open, opening time
 * while closed — and leaves the sentence around it to the caller, which owns
 * the language it is spoken in.
 */
export function openInfo(
  opens: string | null,
  closes: string | null,
  now = new Date(),
): { open: boolean; time: string } | null {
  if (!opens || !closes) return null

  const parse = (value: string) => {
    const [hours, minutes] = value.split(':').map(Number)
    if (Number.isNaN(hours)) return null
    return hours * 60 + (minutes || 0)
  }

  const start = parse(opens)
  const end = parse(closes)
  if (start === null || end === null) return null

  const minute = now.getHours() * 60 + now.getMinutes()
  // Handles a span crossing midnight, however unlikely on a campus.
  const open = start <= end ? minute >= start && minute < end : minute >= start || minute < end

  const clock = (total: number) => {
    const hours = Math.floor(total / 60) % 24
    const minutes = total % 60
    const suffix = hours < 12 ? 'am' : 'pm'
    const display = hours % 12 === 0 ? 12 : hours % 12
    return minutes ? `${display}:${String(minutes).padStart(2, '0')} ${suffix}` : `${display} ${suffix}`
  }

  return open ? { open: true, time: clock(end) } : { open: false, time: clock(start) }
}

/**
 * One small labelled fact in the row under a place's name — the facts someone
 * standing outside actually acts on, pulled out of the table below so they can
 * be read without scrolling.
 */
export function MetaChip({
  icon,
  label,
  color,
  background,
}: {
  icon?: ReactNode
  label: string
  /** Text and icon colour; defaults to the theme's text. */
  color?: string
  /** Chip fill; defaults to the surface colour. */
  background?: string
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={[styles.chip, background ? { backgroundColor: background } : null]}>
      {icon}
      <Text style={[styles.label, color ? { color } : null]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

export function MetaChipRow({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return <View style={styles.row}>{children}</View>
}

const makeStyles = (t: Theme) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: t.colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    height: 30,
  },
  label: { fontFamily: fonts.bodySemi, fontSize: 12, color: t.colors.text },
})
