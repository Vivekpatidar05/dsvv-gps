import { useEffect, useMemo, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import {
  CameraOff,
  ChevronRight,
  Clock,
  Footprints,
  Landmark,
  Shirt,
  TriangleAlert,
  View as View360,
} from 'lucide-react-native'
import { useTouristSpots } from '@/hooks/useTouristSpots'
import { touristCategoryLabel } from '@/lib/tourist'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { toThumbnailUrl } from '@/lib/details'
import {
  colors,
  fonts,
  glyphFor,
  gradientFor,
  gradients,
  radius,
  shadow,
  spacing,
  touristSpotColor,
} from '@/lib/theme'
import { GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'
import type { TouristSpot } from '@/types/database'
import { FilterChips, Pill } from '@/components/ui/Chips'
import { FadeInUp, PressCard } from '@/components/ui/Motion'
import { ListSkeleton } from '@/components/ui/Shimmer'

export default function TouristModeScreen() {
  const router = useRouter()
  const { spots, loading, error, reload } = useTouristSpots()
  const [category, setCategory] = useState<string>('all')
  const [here, setHere] = useState<Location.LocationObject | null>(null)

  useEffect(() => {
    let cancelled = false
    Location.getForegroundPermissionsAsync()
      .then(({ granted }) => (granted ? Location.getCurrentPositionAsync({}) : null))
      .then((position) => {
        if (!cancelled && position) setHere(position)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const filters = useMemo(() => {
    const categories = [...new Set(spots.map((spot) => spot.category))]
    return [
      { value: 'all', label: 'All' },
      ...categories.map((value) => ({ value, label: touristCategoryLabel(value) })),
    ]
  }, [spots])

  const visible = useMemo(() => {
    const filtered =
      category === 'all' ? spots : spots.filter((spot) => spot.category === category)

    if (!here) return filtered

    // Nearest first — the list in the design shows "0.3 km away", which is
    // only useful if the closest is also at the top.
    return [...filtered].sort(
      (a, b) => distanceMetres(here.coords, a) - distanceMetres(here.coords, b),
    )
  }, [spots, category, here])

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <GradientView colors={gradients.saffron} style={styles.header}>
        <View style={styles.headerRow}>
          <Landmark size={20} color={colors.white} />
          <Text style={styles.headerTitle}>Tourist Mode</Text>
        </View>
        <Text style={styles.headerSub}>
          {loading
            ? 'Loading…'
            : here
              ? `${spots.length} ${spots.length === 1 ? 'spot' : 'spots'} near you`
              : `${spots.length} heritage ${spots.length === 1 ? 'site' : 'sites'} on campus`}
        </Text>
      </GradientView>

      {filters.length > 2 && (
        <FilterChips options={filters} value={category} onChange={setCategory} />
      )}

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      >
        {loading && spots.length === 0 && <ListSkeleton count={5} />}

        {error && (
          <Pressable style={styles.error} onPress={reload}>
            <TriangleAlert size={16} color={colors.clay} />
            <Text style={styles.errorText}>{error} Tap to retry.</Text>
          </Pressable>
        )}

        {!loading && !error && spots.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Landmark size={24} color={colors.saffron} />
            </View>
            <Text style={styles.emptyTitle}>Nothing published yet</Text>
            <Text style={styles.emptyBody}>
              Temples and heritage sites appear here once they are added in the admin dashboard.
            </Text>
          </View>
        )}

        {visible.map((spot, index) => (
          <FadeInUp key={spot.id} index={index}>
            <SpotCard
              spot={spot}
              metres={here ? distanceMetres(here.coords, spot) : null}
              onPress={() =>
                router.push({ pathname: '/spot/[slug]', params: { slug: spot.slug } })
              }
            />
          </FadeInUp>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

function SpotCard({
  spot,
  metres,
  onPress,
}: {
  spot: TouristSpot
  metres: number | null
  onPress: () => void
}) {
  return (
    <PressCard style={styles.card} onPress={onPress}>
      <GradientView colors={gradientFor(spot.category)} style={styles.thumb}>
        {spot.cover_photo ? (
          <CoverImage uri={toThumbnailUrl(spot.cover_photo)} fallbackUri={spot.cover_photo} />
        ) : (
          <Text style={styles.glyph}>{glyphFor(spot.category)}</Text>
        )}
      </GradientView>

      <View style={styles.cardBody}>
        <Text style={styles.name} numberOfLines={2}>
          {spot.name}
        </Text>

        <View style={styles.pills}>
          <Pill label={touristCategoryLabel(spot.category)} tone={touristSpotColor} />
          {metres !== null && (
            <View style={styles.distance}>
              <Footprints size={12} color={colors.muted} />
              <Text style={styles.distanceText}>{formatDistance(metres)} away</Text>
            </View>
          )}
        </View>

        <View style={styles.badges}>
          {spot.best_visit_time ? (
            <Badge icon={<Clock size={11} color={colors.saffron} />} text={spot.best_visit_time} />
          ) : null}
          {spot.dress_code ? (
            <Badge icon={<Shirt size={11} color={colors.indigo} />} text={spot.dress_code} />
          ) : null}
          {!spot.photography_allowed && (
            <Badge icon={<CameraOff size={11} color={colors.clay} />} text="No photos" />
          )}
          {spot.panorama_url ? (
            <Badge icon={<View360 size={11} color={colors.teal} />} text="360°" />
          ) : null}
        </View>
      </View>

      <ChevronRight size={20} color={colors.muted} />
    </PressCard>
  )
}

function Badge({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <View style={styles.badge}>
      {icon}
      <Text style={styles.badgeText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: {
    overflow: 'hidden',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { fontFamily: fonts.heading, fontSize: 20, color: colors.white },
  headerSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 2,
  },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadow.soft,
  },
  thumb: {
    width: 72,
    height: 82,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glyph: { fontSize: 30 },
  cardBody: { flex: 1 },
  name: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink },
  pills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  distance: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  distanceText: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.paper,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    maxWidth: 140,
  },
  badgeText: { fontFamily: fonts.body, fontSize: 10, color: colors.muted },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#B23B2E14',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.clay },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.saffronLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
    color: colors.ink,
    marginTop: spacing.md,
  },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
})
