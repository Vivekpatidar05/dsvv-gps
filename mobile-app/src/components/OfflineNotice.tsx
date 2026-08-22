import { StyleSheet, Text, View } from 'react-native'
import { CloudOff } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

function describeAge(cachedAt: number | null): string {
  if (!cachedAt) return 'saved earlier'

  const minutes = Math.floor((Date.now() - cachedAt) / 60000)
  if (minutes < 1) return 'saved just now'
  if (minutes < 60) return `saved ${minutes} minute${minutes === 1 ? '' : 's'} ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `saved ${hours} hour${hours === 1 ? '' : 's'} ago`

  const days = Math.floor(hours / 24)
  return `saved ${days} day${days === 1 ? '' : 's'} ago`
}

/**
 * Shown when the app is displaying saved data because the network is
 * unreachable.
 *
 * Quiet on purpose — the visitor's task is unaffected, and everything they can
 * see still works. What they need to know is only that it might be out of date,
 * which is why the age is stated rather than a bare "offline".
 */
export function OfflineNotice({
  cachedAt,
  compact = false,
}: {
  cachedAt?: number | null
  compact?: boolean
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={[styles.bar, compact && styles.compact]}>
      <CloudOff size={14} color={t.colors.accent} />
      <Text style={styles.text} numberOfLines={2}>
        Offline — showing campus information {describeAge(cachedAt ?? null)}.
      </Text>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.accentSoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  compact: {
    borderRadius: radius.pill,
  },
  text: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    color: t.colors.text,
  },
})
