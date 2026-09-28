import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Share, StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import {
  Camera,
  CameraOff,
  Clock,
  Footprints,
  Landmark,
  Shirt,
  Sparkles,
} from 'lucide-react-native'
import { fetchTouristSpotBySlug } from '@/lib/details'
import { useCachedQuery } from '@/hooks/useCachedQuery'
import { useAudioGuide } from '@/hooks/useAudioGuide'
import { touristCategoryLabel } from '@/lib/tourist'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n, useLocalised } from '@/lib/i18n'
import type { TouristSpot } from '@/types/database'
import { AudioGuide } from '@/components/AudioGuide'
import { OfflineNotice } from '@/components/OfflineNotice'
import { PanoramaViewer } from '@/components/PanoramaViewer'
import { PhotoGallery } from '@/components/PhotoGallery'
import { ParallaxHero } from '@/components/detail/ParallaxHero'
import { DetailActionBar } from '@/components/detail/DetailActionBar'
import { MetaChip, MetaChipRow } from '@/components/detail/QuickFacts'
import {
  DetailState,
  ExpandableParagraph,
  Fact,
  SectionTitle,
} from '@/components/DetailScaffold'
import { FadeInUp } from '@/components/ui/Motion'
import { NextPlaces } from '@/components/detail/NextPlaces'
import { recordPlaceView } from '@/lib/visit-learning'

export default function TouristSpotDetailScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const router = useRouter()
  const scrollY = useRef(new Animated.Value(0)).current
  const [here, setHere] = useState<Location.LocationObject | null>(null)

  const query = useCachedQuery(slug ? `spot:${slug}` : null, () =>
    fetchTouristSpotBySlug(slug!),
  )
  const spot: TouristSpot | null = query.data ?? null

  // An anonymous place event, for "where people go next" (lib/learning.ts).
  // Keyed on the id: the cached copy and the fresh one are one visit.
  const spotId = spot?.id ?? null
  useEffect(() => {
    if (spotId) recordPlaceView({ id: spotId, kind: 'spot' })
  }, [spotId])

  useEffect(() => {
    let cancelled = false
    Location.getForegroundPermissionsAsync()
      .then(({ granted }) => (granted ? Location.getLastKnownPositionAsync() : null))
      .then((position) => {
        if (!cancelled && position) setHere(position)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const guide = useAudioGuide({
    description: spot?.description ?? null,
    descriptionHi: spot?.description_hi ?? null,
    ready: spot !== null,
  })

  const heroPhotos = useMemo(() => {
    if (!spot) return []
    const set = spot.cover_photo ? [spot.cover_photo] : []
    for (const url of spot.photos) {
      if (!set.includes(url)) set.push(url)
    }
    return set
  }, [spot])

  if (query.loading || query.error || spot === null) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true, title: tr('touristSpotTitle') }} />
        <DetailState
          loading={query.loading}
          error={query.error}
          notFound={!query.loading && !query.error && spot === null}
        />
      </>
    )
  }

  const metres = here ? distanceMetres(here.coords, spot) : null

  const spotCategory = (value: string): string => {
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
  }

  // Used for the heading, and for the name carried into directions, the
  // compass and a shared link — a visitor reading Hindi should see the same
  // words wherever the place is named.
  const displayName = localised(spot.name, spot.name_hi) ?? spot.name

  const goNavigate = () =>
    router.push({
      pathname: '/navigate',
      params: {
        name: displayName,
        lat: String(spot.latitude),
        lng: String(spot.longitude),
        id: spot.id,
        kind: 'spot',
      },
    })

  const goPointMe = () =>
    router.push({
      pathname: '/ar',
      params: {
        name: displayName,
        lat: String(spot.latitude),
        lng: String(spot.longitude),
      },
    })

  const share = () =>
    Share.share({
      message: tr('shareMessage', { name: displayName, link: `dsvvgps://spot/${spot.slug}` }),
    }).catch(() => undefined)

  return (
    <>
      {/* The hero carries its own back button, so no native header. */}
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.screen}>
        <Animated.ScrollView
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: true },
          )}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <ParallaxHero
            photos={heroPhotos}
            category="heritage"
            scrollY={scrollY}
            onShare={share}
            place={{ id: spot.id, kind: 'spot', slug: spot.slug, name: spot.name, nameHi: spot.name_hi, category: spot.category, shortDesc: spot.short_desc, shortDescHi: spot.short_desc_hi, latitude: spot.latitude, longitude: spot.longitude, coverPhoto: spot.cover_photo, altNames: [], color: t.colors.accent }}
          />

          <View style={styles.card}>
            <View style={[styles.categoryChip, { backgroundColor: `${t.spotColor}1F` }]}>
              <View style={[styles.dot, { backgroundColor: t.spotColor }]} />
              <Text style={[styles.categoryText, { color: t.spotColor }]}>
                {spotCategory(spot.category)}
              </Text>
            </View>

            <Text style={styles.name}>{displayName}</Text>

            <MetaChipRow>
              {metres !== null && (
                <MetaChip
                  icon={<Footprints size={13} color={t.colors.brand} />}
                  label={tr('distMins', {
                    distance: formatDistance(metres),
                    mins: Math.max(1, Math.round(metres / 80)),
                  })}
                />
              )}
              {spot.best_visit_time ? (
                <MetaChip
                  icon={<Clock size={13} color={t.colors.textMuted} />}
                  label={tr('bestPrefix', {
                    time: localised(spot.best_visit_time, spot.best_visit_time_hi) ?? '',
                  })}
                />
              ) : null}
              <MetaChip
                icon={
                  spot.photography_allowed ? (
                    <Camera size={13} color={t.colors.success} />
                  ) : (
                    <CameraOff size={13} color={t.colors.danger} />
                  )
                }
                label={spot.photography_allowed ? tr('photosAllowed') : tr('noPhotography')}
                color={spot.photography_allowed ? t.colors.success : t.colors.danger}
                background={
                  spot.photography_allowed ? t.colors.successSoft : t.colors.dangerSoft
                }
              />
            </MetaChipRow>

            {query.stale && (
              <View style={styles.noticeWrap}>
                <OfflineNotice cachedAt={query.cachedAt} />
              </View>
            )}

            {spot.short_desc ? (
              <Text style={styles.lede}>
                {localised(spot.short_desc, spot.short_desc_hi)}
              </Text>
            ) : null}

            {/* Above anything else: someone deciding whether to walk over needs
                the rules, not the history. */}
            {spot.dress_code ? (
              <View style={styles.notice}>
                <Shirt size={16} color={t.colors.accent} />
                <View style={styles.noticeBody}>
                  <Text style={styles.noticeLabel}>{tr('dressCode')}</Text>
                  <Text style={styles.noticeText}>
                    {localised(spot.dress_code, spot.dress_code_hi)}
                  </Text>
                </View>
              </View>
            ) : null}

            <AudioGuide guide={guide} />

            {spot.description ? (
              <FadeInUp index={0}>
                <SectionTitle>{tr('about')}</SectionTitle>
                <ExpandableParagraph text={spot.description} />
              </FadeInUp>
            ) : null}

            {spot.spiritual_significance ? (
              <FadeInUp index={1}>
                <SectionTitle>{tr('spiritualSignificance')}</SectionTitle>
                <ExpandableParagraph
                  text={
                    localised(
                      spot.spiritual_significance,
                      spot.spiritual_significance_hi,
                    ) ?? ''
                  }
                />
              </FadeInUp>
            ) : null}

            <FadeInUp index={2}>
              <SectionTitle>{tr('visiting')}</SectionTitle>
              <View style={styles.facts}>
                <Fact
                  icon={Clock}
                  label={tr('bestTime')}
                  value={localised(spot.best_visit_time, spot.best_visit_time_hi)}
                />
                <Fact
                  icon={Sparkles}
                  label={tr('period')}
                  value={localised(spot.historical_period, spot.historical_period_hi)}
                />
                <Fact
                  icon={Shirt}
                  label={tr('dressCode')}
                  value={localised(spot.dress_code, spot.dress_code_hi)}
                />
                <Fact
                  icon={Camera}
                  label={tr('photography')}
                  value={spot.photography_allowed ? tr('allowed') : tr('notPermitted')}
                />
                <Fact
                  icon={Landmark}
                  label={tr('categoryLabel')}
                  value={spotCategory(spot.category)}
                />
              </View>
            </FadeInUp>

            <NextPlaces placeId={spot.id} from={spot} />

            {spot.photos.length > 0 && (
              <FadeInUp index={3}>
                <SectionTitle>{tr('gallery')}</SectionTitle>
                <PhotoGallery photos={spot.photos} />
              </FadeInUp>
            )}

            {spot.panorama_url && (
              <FadeInUp index={4}>
                <SectionTitle>{tr('lookAround')}</SectionTitle>
                <PanoramaViewer url={spot.panorama_url} />
              </FadeInUp>
            )}
          </View>
        </Animated.ScrollView>

        <DetailActionBar onNavigate={goNavigate} onPointMe={goPointMe} audio={guide} />
      </View>
    </>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  content: { paddingBottom: 132 },
  card: {
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: 0,
    paddingHorizontal: 23,
    paddingTop: 23,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    height: 26,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  categoryText: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  name: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.5,
    color: t.colors.text,
    marginTop: spacing.sm,
  },
  noticeWrap: { marginTop: spacing.md },
  lede: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: t.colors.textMuted,
    marginTop: spacing.lg,
  },
  notice: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: t.colors.accentSoft,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  noticeBody: { flex: 1 },
  noticeLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: t.colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  noticeText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: t.colors.text,
    marginTop: 1,
  },
  facts: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    ...t.shadow.soft,
  },
})
