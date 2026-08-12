import type { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { TriangleAlert } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/lib/theme'

/** Full-screen loading, error and not-found states for a detail screen. */
export function DetailState({
  loading,
  error,
  notFound,
}: {
  loading: boolean
  error: string | null
  notFound: boolean
}) {
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    )
  }

  return (
    <View style={styles.centered}>
      <View style={styles.warnIcon}>
        <TriangleAlert size={24} color={colors.saffron} />
      </View>
      <Text style={styles.title}>{notFound ? 'Not found' : 'Could not load this place'}</Text>
      <Text style={styles.body}>
        {notFound
          ? 'This QR code points at something that is no longer published. The sign may be out of date.'
          : error}
      </Text>
    </View>
  )
}

/**
 * One labelled fact, hidden entirely when the column is empty.
 *
 * Rows carry an icon so the list scans as information rather than a form: a
 * visitor looking for opening hours finds the clock before reading any words.
 */
export function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon
  label: string
  value: string | null | undefined
}) {
  if (!value) return null

  return (
    <View style={styles.fact}>
      <View style={styles.factIcon}>
        <Icon size={15} color={colors.indigo} />
      </View>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.sectionTitle}>{children}</Text>
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <Text style={styles.paragraph}>{children}</Text>
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.paper,
  },
  warnIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.saffronLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: { fontFamily: fonts.heading, fontSize: 18, color: colors.ink },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  paragraph: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 24,
    color: colors.ink,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  factIcon: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    backgroundColor: '#241E5C0F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  factLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  factValue: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink,
    textAlign: 'right',
  },
})
