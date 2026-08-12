import { Image } from 'expo-image'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ArrowRight, Clock, X } from 'lucide-react-native'
import {
  colors,
  fonts,
  glyphFor,
  markerColorFor,
  radius,
  shadow,
  spacing,
  tintFor,
  touristSpotColor,
} from '@/lib/theme'
import { Pill } from '@/components/ui/Chips'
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
  const router = useRouter()
  const tone = place.kind === 'building' ? markerColorFor(place.category ?? '') : touristSpotColor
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
        <X size={18} color={colors.muted} />
      </Pressable>

      <View style={[styles.banner, { backgroundColor: tintFor(place.category) }]}>
        {place.coverPhoto ? (
          <Image source={{ uri: place.coverPhoto }} style={styles.cover} contentFit="cover" />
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
            <Clock size={12} color={colors.muted} />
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
          <ArrowRight size={16} color={colors.white} />
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    ...shadow.lift,
  },
  grabber: {
    alignSelf: 'center',
    width: 42,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.line,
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
    backgroundColor: colors.paper,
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
  cover: { width: '100%', height: '100%' },
  glyph: { fontSize: 40 },
  name: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink,
    marginTop: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  desc: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    marginTop: spacing.sm,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  secondary: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  primary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
  },
  primaryWide: { flex: 1 },
  primaryText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.white },
})
