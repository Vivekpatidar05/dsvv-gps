import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ArrowRight, Clock, X } from 'lucide-react-native'
import { fonts, glyphFor, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { Pill } from '@/components/ui/Chips'
import { CoverImage } from '@/components/ui/CoverImage'
import { formatDistance } from '@/lib/geo'
import type { Place } from '@/lib/places'

/**
 * The card that slides up when a pin is tapped.
 *
 * Two actions, matching how the decision actually splits: find out more, or
 * go there. Navigation now stays inside the app — a route drawn on the campus
 * map rather than a hand-off to Google Maps, which lost the visitor to another
 * app and forgot everything the guide knew about where they were heading.
 */
export function PlaceCard({
  place,
  metres,
  onClose,
}: {
  place: Place
  metres: number | null
  onClose: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const tone = place.kind === 'building' ? t.categoryColor(place.category ?? '') : t.spotColor
  const hasDetail = place.slug !== null

  function openDetail() {
    if (!place.slug) return
    router.push({
      pathname: place.kind === 'building' ? '/building/[slug]' : '/spot/[slug]',
      params: { slug: place.slug },
    })
  }

  function navigate() {
    router.push({
      pathname: '/navigate',
      params: {
        name: place.name,
        lat: String(place.latitude),
        lng: String(place.longitude),
      },
    })
  }

  return (
    <View style={styles.card}>
      <View style={styles.grabber} />

      <Pressable style={styles.close} onPress={onClose} hitSlop={10} accessibilityLabel="Close">
        <X size={18} color={t.colors.textMuted} />
      </Pressable>

      <View style={[styles.banner, { backgroundColor: t.categoryTint(place.category) }]}>
        {place.coverPhoto ? (
          <CoverImage uri={place.coverPhoto} />
        ) : (
          <Text style={styles.glyph}>{glyphFor(place.category)}</Text>
        )}
      </View>

      <Text style={styles.name} numberOfLines={2}>
        {place.name}
      </Text>

      <View style={styles.metaRow}>
        <Pill label={place.category ?? 'Place'} tone={tone} />
        {metres !== null && (
          <View style={styles.meta}>
            <Clock size={12} color={t.colors.textMuted} />
            <Text style={styles.metaText}>{formatDistance(metres)} away</Text>
          </View>
        )}
      </View>

      {place.shortDesc ? (
        <Text style={styles.desc} numberOfLines={2}>
          {place.shortDesc}
        </Text>
      ) : null}

      <View style={styles.actions}>
        {hasDetail && (
          <Pressable style={styles.secondary} onPress={openDetail}>
            <Text style={styles.secondaryText}>View Details</Text>
          </Pressable>
        )}
        <Pressable style={[styles.primary, !hasDetail && styles.primaryWide]} onPress={navigate}>
          <Text style={styles.primaryText}>Navigate</Text>
          <ArrowRight size={16} color={t.colors.onBrand} />
        </Pressable>
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  card: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    ...t.shadow.lift,
  },
  grabber: {
    alignSelf: 'center',
    width: 42,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: t.colors.border,
    marginBottom: spacing.md,
  },
  close: {
    position: 'absolute',
    top: spacing.lg,
    right: spacing.lg,
    zIndex: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    height: 96,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glyph: { fontSize: 40 },
  name: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: t.colors.text,
    marginTop: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontFamily: fonts.body, fontSize: 12, color: t.colors.textMuted },
  desc: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: t.colors.textMuted,
    marginTop: spacing.sm,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  secondary: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: t.colors.text },
  primary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: t.colors.brandDeep,
  },
  primaryWide: { flex: 1 },
  primaryText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: t.colors.onBrand },
})
