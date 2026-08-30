import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { TriangleAlert } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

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
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={t.colors.brand} />
      </View>
    )
  }

  return (
    <View style={styles.centered}>
      <View style={styles.warnIcon}>
        <TriangleAlert size={24} color={t.colors.accent} />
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
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  if (!value) return null

  return (
    <View style={styles.fact}>
      <View style={styles.factIcon}>
        <Icon size={15} color={t.colors.brand} />
      </View>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return <Text style={styles.sectionTitle}>{children}</Text>
}

export function Paragraph({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return <Text style={styles.paragraph}>{children}</Text>
}

/** Above this length a description starts folded behind "Read more". */
const FOLD_AT = 320

/**
 * A long description folded to its first few lines.
 *
 * A wall of history text pushes the facts and photographs below the screen;
 * folding keeps the page scannable while losing nothing — the choice to read
 * everything stays one tap away, in the reader's hands.
 */
export function ExpandableParagraph({ text }: { text: string }) {
  const styles = useThemedStyles(makeStyles)
  const [expanded, setExpanded] = useState(false)
  const foldable = text.length > FOLD_AT

  return (
    <View>
      <Text style={styles.paragraph} numberOfLines={foldable && !expanded ? 5 : undefined}>
        {text}
      </Text>
      {foldable && (
        <Pressable
          onPress={() => setExpanded((open) => !open)}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Text style={styles.readMore}>{expanded ? 'Show less' : 'Read more'}</Text>
        </Pressable>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: t.colors.bg,
  },
  warnIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: { fontFamily: fonts.heading, fontSize: 18, color: t.colors.text },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: t.colors.text,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  paragraph: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 24,
    color: t.colors.text,
  },
  readMore: {
    fontFamily: fonts.bodySemi,
    fontSize: 13.5,
    color: t.colors.brand,
    marginTop: spacing.sm,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  factIcon: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    backgroundColor: t.colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factLabel: { fontFamily: fonts.body, fontSize: 14, color: t.colors.textMuted },
  factValue: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: t.colors.text,
    textAlign: 'right',
  },
})
