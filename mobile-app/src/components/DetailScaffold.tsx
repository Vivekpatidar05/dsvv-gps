import type { ReactNode } from 'react'
import { ActivityIndicator, Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { TriangleAlert } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/lib/theme'

const { width } = Dimensions.get('window')

/** Shared chrome for the building and tourist-spot detail screens. */
export function DetailScaffold({
  loading,
  error,
  notFound,
  photos,
  children,
}: {
  loading: boolean
  error: string | null
  notFound: boolean
  photos: string[]
  children: ReactNode
}) {
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    )
  }

  if (error || notFound) {
    return (
      <View style={styles.centered}>
        <View style={styles.warnIcon}>
          <TriangleAlert size={24} color={colors.saffron} />
        </View>
        <Text style={styles.notFoundTitle}>
          {notFound ? 'Not found' : 'Could not load this place'}
        </Text>
        <Text style={styles.notFoundBody}>
          {notFound
            ? 'This QR code points at something that is no longer published. The sign may be out of date.'
            : error}
        </Text>
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {photos.length > 0 && (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          style={styles.gallery}
        >
          {photos.map((uri) => (
            <Image key={uri} source={{ uri }} style={styles.photo} contentFit="cover" />
          ))}
        </ScrollView>
      )}
      <View style={styles.body}>{children}</View>
    </ScrollView>
  )
}

/** One labelled fact, hidden entirely when the column is empty. */
export function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return (
    <View style={styles.fact}>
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
  notFoundTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
  },
  notFoundBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  gallery: {
    height: 240,
  },
  photo: {
    width,
    height: 240,
    backgroundColor: colors.line,
  },
  body: {
    padding: spacing.lg,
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
    lineHeight: 23,
    color: colors.ink,
  },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  factLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  factValue: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink,
    textAlign: 'right',
  },
})
