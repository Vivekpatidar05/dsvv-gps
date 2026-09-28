import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Share, StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import {
  Accessibility,
  Building2,
  CalendarClock,
  CalendarOff,
  Clock,
  DoorOpen,
  Footprints,
  Globe,
  GraduationCap,
  Landmark,
  Layers,
  Mail,
  Milestone,
  Phone,
  Tag,
  User,
  Users,
} from 'lucide-react-native'
import { fetchBuildingBySlug, logBuildingView } from '@/lib/details'
import { useCachedQuery } from '@/hooks/useCachedQuery'
import { useAudioGuide } from '@/hooks/useAudioGuide'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { categoryKey, useI18n, useLocalised, useLocalisedList } from '@/lib/i18n'
import type { Building } from '@/types/database'
import { AudioGuide } from '@/components/AudioGuide'
import { OfflineNotice } from '@/components/OfflineNotice'
import { PanoramaViewer } from '@/components/PanoramaViewer'
import { PhotoGallery } from '@/components/PhotoGallery'
import { ParallaxHero } from '@/components/detail/ParallaxHero'
import { DetailActionBar } from '@/components/detail/DetailActionBar'
import { MetaChip, MetaChipRow, openInfo } from '@/components/detail/QuickFacts'
import {
  DetailState,
  ExpandableParagraph,
  Fact,
  SectionTitle,
} from '@/components/DetailScaffold'
import { FacilityGrid, FloorGuide } from '@/components/detail/BuildingExtras'
import { InsideBuilding } from '@/components/detail/InsideBuilding'
import { NextPlaces } from '@/components/detail/NextPlaces'
import { recordPlaceView } from '@/lib/visit-learning'
import {
  closedDaysOf,
  entryRuleOf,
  facilitiesOf,
  parseFloorGuide,
} from '@/lib/building-details'
import { FadeInUp, Pulse } from '@/components/ui/Motion'

/** '09:30:00' -> '9:30 am' */
function formatTime(value: string | null): string | null {
  if (!value) return null
  const [hourText, minute] = value.split(':')
  const hour = Number(hourText)
  const suffix = hour < 12 ? 'am' : 'pm'
  const display = hour % 12 === 0 ? 12 : hour % 12
  return `${display}:${minute} ${suffix}`
}

export default function BuildingDetailScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const localisedList = useLocalisedList()
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const router = useRouter()
  const scrollY = useRef(new Animated.Value(0)).current
  const [here, setHere] = useState<Location.LocationObject | null>(null)
  // Re-evaluates "open now" while the screen sits on a desk over a boundary.
  const [, setClockTick] = useState(0)

  const query = useCachedQuery(slug ? `building:${slug}` : null, () =>
    fetchBuildingBySlug(slug!),
  )
  const building: Building | null = query.data ?? null

  // Counted once the record is known, from cache or network alike: the
  // building view for the dashboard's charts, and the place event the visit
  // planner learns "where people go next" from. Keyed on the id, not the
  // record: a cached copy is followed by the fresh one, a different object,
  // and each would otherwise count as a visit of its own.
  const buildingId = building?.id ?? null
  useEffect(() => {
    if (!buildingId) return
    logBuildingView(buildingId)
    recordPlaceView({ id: buildingId, kind: 'building' })
  }, [buildingId])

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

  useEffect(() => {
    const timer = setInterval(() => setClockTick((tick) => tick + 1), 60_000)
    return () => clearInterval(timer)
  }, [])

  const guide = useAudioGuide({
    description: building?.description ?? null,
    descriptionHi: building?.description_hi ?? null,
    ready: building !== null,
  })

  /** Cover first, then the gallery, without repeating the cover. */
  const heroPhotos = useMemo(() => {
    if (!building) return []
    const set = building.cover_photo ? [building.cover_photo] : []
    for (const url of building.photos) {
      if (!set.includes(url)) set.push(url)
    }
    return set
  }, [building])

  /**
   * The rich fields, resolved once.
   *
   * Each section below is hidden entirely when it has nothing to say — a
   * heading over an empty space reads as a page that failed to load, and most
   * buildings will have only some of these filled in for a long while yet.
   */
  const extras = useMemo(() => {
    if (!building) return null

    const closedDays = closedDaysOf(building.closed_on)
    const entryRule = entryRuleOf(building.entry_rule)

    return {
      facilities: facilitiesOf(building.facilities),
      floors: parseFloorGuide(building.floor_guide),
      closedDays,
      entryRule,
      departments:
        localisedList(building.departments, building.departments_hi).join(', ') || null,
      altNames: (building.alt_names ?? []).join(', ') || null,
    }
  }, [building, localisedList])

  if (query.loading || query.error || building === null || extras === null) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true, title: tr('buildingTitle') }} />
        <DetailState
          loading={query.loading}
          error={query.error}
          notFound={!query.loading && !query.error && building === null}
        />
      </>
    )
  }

  const opens = formatTime(building.opens_at)
  const closes = formatTime(building.closes_at)
  const hours = opens && closes ? `${opens} – ${closes}` : opens
  const tone = t.categoryColor(building.category)
  const status = openInfo(building.opens_at, building.closes_at)
  const metres = here ? distanceMetres(here.coords, building) : null
  const catKey = categoryKey(building.category)
  const categoryName = catKey ? tr(catKey) : building.category

  // Used for the heading, and for the name carried into directions, the
  // compass and a shared link — a visitor reading Hindi should see the same
  // words wherever the building is named.
  const displayName = localised(building.name, building.name_hi) ?? building.name

  const goNavigate = () =>
    router.push({
      pathname: '/navigate',
      params: {
        name: displayName,
        lat: String(building.latitude),
        lng: String(building.longitude),
        id: building.id,
        kind: 'building',
      },
    })

  const goPointMe = () =>
    router.push({
      pathname: '/ar',
      params: {
        name: displayName,
        lat: String(building.latitude),
        lng: String(building.longitude),
      },
    })

  const share = () =>
    Share.share({
      message: tr('shareMessage', {
        name: displayName,
        link: `dsvvgps://building/${building.slug}`,
      }),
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
            category={building.category}
            scrollY={scrollY}
            onShare={share}
            place={{ id: building.id, kind: 'building', slug: building.slug, name: building.name, nameHi: building.name_hi, category: building.category, shortDesc: building.short_desc, shortDescHi: building.short_desc_hi, latitude: building.latitude, longitude: building.longitude, coverPhoto: building.cover_photo, altNames: [], color: t.colors.accent }}
          />

          <View style={styles.card}>
            <View style={[styles.categoryChip, { backgroundColor: `${tone}1F` }]}>
              <View style={[styles.dot, { backgroundColor: tone }]} />
              <Text style={[styles.categoryText, { color: tone }]}>{categoryName}</Text>
            </View>

            <Text style={styles.name}>{displayName}</Text>

            {/* The decisions a visitor makes at a glance, lifted out of the
                facts table: is it open, how far, can I avoid steps. */}
            <MetaChipRow>
              {status && (
                <MetaChip
                  icon={
                    <View style={styles.liveDotWrap}>
                      {status.open && (
                        <Pulse style={styles.liveHalo}>
                          <View
                            style={[styles.liveDot, { backgroundColor: t.colors.success }]}
                          />
                        </Pulse>
                      )}
                      <View
                        style={[
                          styles.liveDot,
                          { backgroundColor: status.open ? t.colors.success : t.colors.danger },
                        ]}
                      />
                    </View>
                  }
                  label={
                    status.open
                      ? tr('openTill', { time: status.time })
                      : tr('closedOpens', { time: status.time })
                  }
                  color={status.open ? t.colors.success : t.colors.danger}
                  background={status.open ? t.colors.successSoft : t.colors.dangerSoft}
                />
              )}
              {metres !== null && (
                <MetaChip
                  icon={<Footprints size={13} color={t.colors.brand} />}
                  label={tr('distMins', {
                    distance: formatDistance(metres),
                    mins: Math.max(1, Math.round(metres / 80)),
                  })}
                />
              )}
              {building.floor_count ? (
                <MetaChip
                  icon={<Layers size={13} color={t.colors.textMuted} />}
                  label={
                    building.floor_count === 1
                      ? tr('floorOne')
                      : tr('floorMany', { n: building.floor_count })
                  }
                />
              ) : null}
              {building.is_accessible && (
                <MetaChip
                  icon={<Accessibility size={13} color={t.colors.success} />}
                  label={tr('stepFree')}
                  color={t.colors.success}
                  background={t.colors.successSoft}
                />
              )}
            </MetaChipRow>

            {query.stale && (
              <View style={styles.noticeWrap}>
                <OfflineNotice cachedAt={query.cachedAt} />
              </View>
            )}

            {building.short_desc ? (
              <Text style={styles.lede}>{building.short_desc}</Text>
            ) : null}

            <AudioGuide guide={guide} />

            {building.description ? (
              <FadeInUp index={0}>
                <SectionTitle>{tr('about')}</SectionTitle>
                <ExpandableParagraph text={building.description} />
              </FadeInUp>
            ) : null}

            <FadeInUp index={1}>
              <SectionTitle>{tr('details')}</SectionTitle>
              <View style={styles.facts}>
                <Fact icon={Clock} label={tr('hours')} value={hours} />
                <Fact
                  icon={CalendarOff}
                  label={tr('closedOn')}
                  value={
                    extras.closedDays.length > 0
                      ? extras.closedDays.map((day) => tr(day.labelKey)).join(', ')
                      : null
                  }
                />
                <Fact
                  icon={DoorOpen}
                  label={tr('entry')}
                  value={extras.entryRule ? tr(extras.entryRule.labelKey) : null}
                />
                <Fact icon={Layers} label={tr('floors')} value={building.floor_count?.toString()} />
                <Fact
                  icon={CalendarClock}
                  label={tr('established')}
                  value={building.established_year?.toString()}
                />
                <Fact
                  icon={Users}
                  label={tr('capacity')}
                  value={localised(building.capacity, building.capacity_hi)}
                />
                <Fact
                  icon={Landmark}
                  label={tr('landmark')}
                  value={localised(building.landmark, building.landmark_hi)}
                />
                <Fact
                  icon={Milestone}
                  label={tr('nearestGate')}
                  value={localised(building.nearest_gate, building.nearest_gate_hi)}
                />
                <Fact icon={Building2} label={tr('categoryLabel')} value={categoryName} />
                <Fact icon={Tag} label={tr('alsoKnownAs')} value={extras.altNames} />
              </View>
            </FadeInUp>

            {extras.facilities.length > 0 && (
              <FadeInUp index={2}>
                <SectionTitle>{tr('facilities')}</SectionTitle>
                <FacilityGrid facilities={building.facilities} />
              </FadeInUp>
            )}

            {extras.floors.length > 0 && (
              <FadeInUp index={3}>
                <SectionTitle>{tr('floorGuide')}</SectionTitle>
                <FloorGuide floors={extras.floors} />
              </FadeInUp>
            )}

            <InsideBuilding buildingId={building.id} slug={building.slug} />

            <NextPlaces placeId={building.id} from={building} />

            {(extras.departments ||
              building.in_charge ||
              building.contact ||
              building.email ||
              building.website_url) && (
              <FadeInUp index={4}>
                <SectionTitle>{tr('contact')}</SectionTitle>
                <View style={styles.facts}>
                  <Fact
                    icon={GraduationCap}
                    label={tr('departments')}
                    value={extras.departments}
                  />
                  <Fact
                    icon={User}
                    label={tr('inCharge')}
                    value={localised(building.in_charge, building.in_charge_hi)}
                  />
                  <Fact
                    icon={Phone}
                    label={tr('contact')}
                    value={building.contact}
                    href={building.contact ? `tel:${building.contact.replace(/\s+/g, '')}` : null}
                  />
                  <Fact
                    icon={Mail}
                    label={tr('email')}
                    value={building.email}
                    href={building.email ? `mailto:${building.email}` : null}
                  />
                  <Fact
                    icon={Globe}
                    label={tr('website')}
                    value={building.website_url}
                    href={building.website_url}
                  />
                </View>
              </FadeInUp>
            )}

            {building.photos.length > 0 && (
              <FadeInUp index={5}>
                <SectionTitle>{tr('gallery')}</SectionTitle>
                <PhotoGallery photos={building.photos} />
              </FadeInUp>
            )}

            {building.panorama_url && (
              <FadeInUp index={6}>
                <SectionTitle>{tr('lookAround')}</SectionTitle>
                <PanoramaViewer url={building.panorama_url} />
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
  // Room for the pinned action bar, so the last section can scroll clear of it.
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
  liveDotWrap: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  liveHalo: {
    position: 'absolute',
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  noticeWrap: { marginTop: spacing.md },
  lede: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: t.colors.textMuted,
    marginTop: spacing.lg,
  },
  facts: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    ...t.shadow.soft,
  },
})
