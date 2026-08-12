import { Image } from 'expo-image'
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { ChevronRight, Navigation, X } from 'lucide-react-native'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'
import type { Place } from '@/lib/places'

const KIND_LABEL: Record<Place['kind'], string> = {
  building: 'Building',
  spot: 'Tourist spot',
  photo: 'Photo spot',
}

/**
 * Opens the device's map app with directions to a place.
 *
 * This is the MVP navigation strategy from the spec: rather than building
 * turn-by-turn routing, hand off to Google Maps, which already knows the roads
 * and the visitor already trusts. Free, and correct on day one.
 */
function openDirections(place: Place) {
  const label = encodeURIComponent(place.name)
  const coords = `${place.latitude},${place.longitude}`

  const url = Platform.select({
    android: `geo:${coords}?q=${coords}(${label})`,
    ios: `maps://?daddr=${coords}`,
    default: `https://www.google.com/maps/dir/?api=1&destination=${coords}`,
  })

  Linking.openURL(url).catch(() => {
    // No map app installed — fall back to the browser, which always works.
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${coords}`)
  })
}

export function PlaceCard({
  place,
  onClose,
  onOpenDetail,
}: {
  place: Place
  onClose: () => void
  onOpenDetail: (place: Place) => void
}) {
  // Photo spots have no detail screen — they are a pin and a caption.
  const hasDetail = place.slug !== null

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {place.coverPhoto ? (
          <Image source={{ uri: place.coverPhoto }} style={styles.thumb} contentFit="cover" />
        ) : (
          <View style={[styles.thumb, { backgroundColor: `${place.color}1A` }]} />
        )}

        <View style={styles.text}>
          <View style={styles.kindRow}>
            <View style={[styles.dot, { backgroundColor: place.color }]} />
            <Text style={styles.kind}>{KIND_LABEL[place.kind]}</Text>
          </View>
          <Text style={styles.name} numberOfLines={2}>
            {place.name}
          </Text>
          {place.shortDesc ? (
            <Text style={styles.desc} numberOfLines={2}>
              {place.shortDesc}
            </Text>
          ) : null}
        </View>

        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
          <X size={20} color={colors.muted} />
        </Pressable>
      </View>

      <View style={styles.actions}>
        <Pressable style={styles.secondary} onPress={() => openDirections(place)}>
          <Navigation size={16} color={colors.indigo} />
          <Text style={styles.secondaryText}>Directions</Text>
        </Pressable>

        {hasDetail && (
          <Pressable style={styles.primary} onPress={() => onOpenDetail(place)}>
            <Text style={styles.primaryText}>Details &amp; audio</Text>
            <ChevronRight size={16} color={colors.white} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.lg,
    ...shadow.lift,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
  },
  text: {
    flex: 1,
  },
  kindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  kind: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  name: {
    fontFamily: fonts.heading,
    fontSize: 17,
    color: colors.ink,
    marginTop: 2,
  },
  desc: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  secondaryText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.indigo,
  },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    flex: 1.4,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
  },
  primaryText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.white,
  },
})
