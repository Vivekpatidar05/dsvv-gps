import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { fonts, radius, spacing, text } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n, useLocalised } from '@/lib/i18n'
import { GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import type { TouristSpot } from '@/types/database'
import { FilterChips, Pill } from '@/components/ui/Chips'
import { FadeInUp, PressCard } from '@/components/ui/Motion'
import { ListSkeleton } from '@/components/ui/Shimmer'
import { CampusHeader } from '@/components/ui/CampusHeader'
import { CampusPhoto } from '@/components/ui/CampusPhoto'
import { SavePlaceButton } from '@/components/ui/SavePlaceButton'

export default function TouristModeScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const { spots, loading, error, reload } = useTouristSpots()
  const [category, setCategory] = useState<string>('all')
  const [here, setHere] = useState<Location.LocationObject | null>(null)

  useEffect(() => {
    let cancelled = false
    // The original call — see the note in the home screen.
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

  const spotCategory = useCallback(
    (value: string): string => {
      switch (value) {
        case 'temple':
          return tr('catTemples')
        case 'heritage':
          return tr('catHeritage')
        case 'garden':
          return tr('catGarden')
        case 'research':
          return tr('catResearch')
        default:
          return touristCategoryLabel(value)
      }
    },
    [tr],
  )

  const filters = useMemo(() => {
    const categories = [...new Set(spots.map((spot) => spot.category))]
    return [
      { value: 'all', label: tr('catAll') },
      ...categories.map((value) => ({ value, label: spotCategory(value) })),
    ]
  }, [spots, tr, spotCategory])

  const bannerPhoto = useMemo(
    () => spots.find((spot) => spot.cover_photo)?.cover_photo ?? null,
    [spots],
  )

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
      <CampusHeader />
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>{tr('tabTourist')}</Text>
        </View>
        <Text style={styles.headerSub}>
          {loading
            ? tr('loading')
            : here
              ? spots.length === 1
                ? tr('oneSpotNearYou')
                : tr('nSpotsNearYou', { n: spots.length })
              : spots.length === 1
                ? tr('oneHeritageOnCampus')
                : tr('nHeritageOnCampus', { n: spots.length })}
        </Text>
      </View>

      {filters.length > 2 && (
        <FilterChips options={filters} value={category} onChange={setCategory} />
      )}

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      >
        <View style={styles.exploreHero}>
          {/* A heritage photograph where one exists, so this banner and the
            home screen are not the same picture twice. */}
          <CampusPhoto uri={bannerPhoto} />
          <GradientView colors={t.colors.photoScrim} style={StyleSheet.absoluteFill} />
          <Text style={styles.exploreTitle}>{tr('campusExploreTitle')}</Text>
          <Text style={styles.exploreBody}>{tr('campusExploreBody')}</Text>
        </View>
        {loading && spots.length === 0 && <ListSkeleton count={5} />}

        {error && (
          <Pressable style={styles.error} onPress={reload}>
            <TriangleAlert size={16} color={t.colors.danger} />
            <Text style={styles.errorText}>
              {error} {tr('tapToRetry')}
            </Text>
          </Pressable>
        )}

        {!loading && !error && spots.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Landmark size={24} color={t.colors.accent} />
            </View>
            <Text style={styles.emptyTitle}>{tr('nothingPublished')}</Text>
            <Text style={styles.emptyBody}>{tr('spotsAppear')}</Text>
          </View>
        )}

        {visible.map((spot, index) => (
          <FadeInUp key={spot.id} index={index}>
            <SpotCard
              spot={spot}
              label={spotCategory(spot.category)}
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
  label,
  metres,
  onPress,
}: {
  spot: TouristSpot
  /** The category name, already in the app's language. */
  label: string
  metres: number | null
  onPress: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const localised = useLocalised()
  return (
    <View style={styles.card}>
    <PressCard style={styles.cardOpen} onPress={onPress}>
      <GradientView colors={t.categoryGradient(spot.category)} style={styles.thumb}>
        {spot.cover_photo ? (
          <CoverImage uri={toThumbnailUrl(spot.cover_photo)} fallbackUri={spot.cover_photo} />
        ) : (
          <CategoryIcon category={spot.category} size={28} color={t.colors.white} />
        )}
      </GradientView>

      <View style={styles.cardBody}>
        <Text style={styles.name} numberOfLines={2}>
          {localised(spot.name, spot.name_hi)}
        </Text>

        <View style={styles.pills}>
          <Pill label={label} tone={t.spotColor} />
          {metres !== null && (
            <View style={styles.distance}>
              <Footprints size={12} color={t.colors.textMuted} />
              <Text style={styles.distanceText}>
                {tr('distanceAway', { distance: formatDistance(metres) })}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.badges}>
          {spot.best_visit_time ? (
            <Badge
              icon={<Clock size={11} color={t.colors.accent} />}
              text={localised(spot.best_visit_time, spot.best_visit_time_hi) ?? ''}
            />
          ) : null}
          {spot.dress_code ? (
            <Badge
              icon={<Shirt size={11} color={t.colors.brand} />}
              text={localised(spot.dress_code, spot.dress_code_hi) ?? ''}
            />
          ) : null}
          {!spot.photography_allowed && (
            <Badge
              icon={<CameraOff size={11} color={t.colors.danger} />}
              text={tr('noPhotosBadge')}
            />
          )}
          {spot.panorama_url ? (
            <Badge icon={<View360 size={11} color={t.colors.success} />} text="360°" />
          ) : null}
        </View>
      </View>
    </PressCard>
    <SavePlaceButton place={{ id: spot.id, kind: 'spot', slug: spot.slug, name: spot.name, nameHi: spot.name_hi, category: spot.category, shortDesc: spot.short_desc, shortDescHi: spot.short_desc_hi, latitude: spot.latitude, longitude: spot.longitude, coverPhoto: spot.cover_photo, altNames: [], color: t.colors.accent }} />
    </View>
  )
}

function Badge({ icon, text }: { icon: React.ReactNode; text: string }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.badge}>
      {icon}
      <Text style={styles.badgeText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  header: {
    overflow: 'hidden',
    paddingHorizontal: 22,
    paddingTop: 0,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { fontFamily: fonts.display, fontSize: 34, letterSpacing: -0.7, color: t.colors.text },
  headerSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: t.colors.textMuted,
    marginTop: 8,
  },
  list: { paddingHorizontal: 22, paddingBottom: spacing.xxl },
  exploreHero: { backgroundColor: t.colors.surfaceAlt, borderRadius: 20, minHeight: 185, padding: 20, justifyContent: 'flex-end', overflow: 'hidden', marginBottom: 16 },
  exploreTitle: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.4, color: t.colors.onPhoto },
  exploreBody: { fontFamily: fonts.body, fontSize: 12, lineHeight: 19, color: t.colors.onPhotoMuted, marginTop: 8 },
  cardOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: t.colors.border,
  },
  thumb: {
    width: 66,
    height: 76,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardBody: { flex: 1 },
  name: { fontFamily: fonts.heading, fontSize: 14, color: t.colors.text },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  distance: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  distanceText: { fontFamily: fonts.body, fontSize: 11, color: t.colors.textMuted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: t.colors.bg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    maxWidth: 140,
  },
  badgeText: { ...text.caption, color: t.colors.textMuted },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: t.colors.danger },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
    color: t.colors.text,
    marginTop: spacing.md,
  },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
})
