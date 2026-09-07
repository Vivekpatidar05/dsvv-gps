import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import {
  ChevronRight,
  CloudDownload,
  Footprints,
  Info,
  Landmark,
  Map as MapIcon,
  Navigation,
  ScanLine,
  Search,
} from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { toThumbnailUrl } from '@/lib/details'
import { fonts, radius, spacing, type Gradient } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { greetingKey, useI18n, useLocalised, type StrKey } from '@/lib/i18n'
import { GradientTile, GradientView } from '@/components/ui/Gradient'
import { MeshGradient } from '@/components/ui/Mesh'
import { BlurView } from 'expo-blur'
import { CoverImage } from '@/components/ui/CoverImage'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { FadeInUp, PressCard, Pulse } from '@/components/ui/Motion'
import { Shimmer } from '@/components/ui/Shimmer'
import { AppearanceButton } from '@/components/ui/AppearanceToggle'
import { LanguageButton } from '@/components/ui/LanguageToggle'
import type { Place } from '@/lib/places'

const CATEGORIES: { value: string; labelKey: StrKey }[] = [
  { value: 'academic', labelKey: 'catAcademic' },
  { value: 'hostel', labelKey: 'catHostels' },
  { value: 'temple', labelKey: 'catTemples' },
  { value: 'admin', labelKey: 'catAdmin' },
  { value: 'sports', labelKey: 'catSports' },
  { value: 'facility', labelKey: 'catFacilities' },
]

/**
 * The first thing a visitor sees.
 *
 * The map used to open cold, which asks someone standing at the main gate to
 * work out what the app can do from a screen of pins. This is the answer to
 * "where am I and what now?": one tap to every task, the nearest places already
 * worked out, and the campus counted so the app looks alive even before the
 * visitor moves.
 */
export default function HomeScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const { places, loading, refreshing, reload } = usePlaces()
  const [here, setHere] = useState<Location.LocationObject | null>(null)

  useEffect(() => {
    let cancelled = false
    // The original call. Nothing here blocks the screen, so there is no hang
    // to protect against — and a "safer" replacement stopped producing fixes
    // on real handsets, which cost the nearby list and every distance.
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

  const buildings = useMemo(
    () => places.filter((place) => place.kind === 'building'),
    [places],
  )
  const spots = useMemo(() => places.filter((place) => place.kind === 'spot'), [places])

  const counts = useMemo(() => {
    const table: Record<string, number> = {}
    for (const place of buildings) {
      if (place.category) table[place.category] = (table[place.category] ?? 0) + 1
    }
    return table
  }, [buildings])

  /** Nearest six once location is known, otherwise the first six as a preview. */
  const nearby = useMemo(() => {
    const listed = places.filter((place) => place.slug)
    if (!here) return listed.slice(0, 6)
    return [...listed]
      .sort((a, b) => distanceMetres(here.coords, a) - distanceMetres(here.coords, b))
      .slice(0, 6)
  }, [places, here])

  /** Only meaningful once we actually know where the visitor is standing. */
  const closest = here ? (nearby[0] ?? null) : null

  const openPlace = (place: Place) => {
    if (!place.slug) return
    router.push(
      place.kind === 'building'
        ? { pathname: '/building/[slug]', params: { slug: place.slug } }
        : { pathname: '/spot/[slug]', params: { slug: place.slug } },
    )
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={reload}
            colors={[t.colors.brand]}
            tintColor={t.colors.brand}
          />
        }
      >
        {/* Deep indigo with two soft lights on it — see MeshGradient. */}
        <MeshGradient style={styles.hero}>

          <SafeAreaView edges={['top']}>
            <View style={styles.heroTop}>
              <View style={styles.live}>
                <Pulse style={styles.liveHalo}>
                  <View style={styles.liveDot} />
                </Pulse>
                <View style={styles.liveCore} />
                <Text style={styles.liveText}>
                  {here ? tr('onCampus') : tr('campusGuide')}
                </Text>
              </View>

              <View style={styles.heroActions}>
                <LanguageButton />
                <AppearanceButton />
                <Pressable
                  style={styles.iconButton}
                  onPress={() => router.push('/about')}
                  accessibilityRole="button"
                  accessibilityLabel="About this app"
                >
                  <Info size={18} color={t.colors.onBrand} />
                </Pressable>
              </View>
            </View>

            <Text style={styles.greeting}>{tr(greetingKey())}</Text>
            <Text style={styles.heroTitle}>{tr('welcome')}</Text>
            <Text style={styles.heroSub}>{tr('university')}</Text>

            {/* Real frosted glass over the mesh. The colours behind it stay
                readable through the blur, which a flat translucent panel
                cannot do — it just greys them. */}
            <BlurView
              intensity={28}
              tint="light"
              experimentalBlurMethod="dimezisBlurView"
              style={styles.stats}
            >
              <Stat value={buildings.length} label={tr('statBuildings')} loading={loading} />
              <View style={styles.statDivider} />
              <Stat value={spots.length} label={tr('statHeritage')} loading={loading} />
              <View style={styles.statDivider} />
              <Stat value={93} label={tr('statAcres')} />
            </BlurView>
          </SafeAreaView>
        </MeshGradient>

        <View style={styles.searchLift}>
          <Pressable
            style={styles.search}
            onPress={() => router.push('/buildings')}
            accessibilityRole="search"
            accessibilityLabel="Search the campus"
          >
            <Search size={18} color={t.colors.textMuted} />
            <Text style={styles.searchText}>{tr('searchHome')}</Text>
          </Pressable>
        </View>

        {/* First card after the search, not last on the page: "walk me to the
            nearest thing" is the likeliest task for someone standing on
            campus, and burying it below the fold made it a secret. */}
        {closest && (
          <FadeInUp index={0}>
            <PressCard
              style={styles.banner}
              onPress={() =>
                router.push({
                  pathname: '/navigate',
                  params: {
                    lat: String(closest.latitude),
                    lng: String(closest.longitude),
                    name: closest.name,
                  },
                })
              }
            >
              <GradientView colors={t.gradients.night} style={styles.bannerFill}>
                <View style={styles.bannerIcon}>
                  <Navigation size={18} color={t.colors.onBrand} />
                </View>
                <View style={styles.bannerBody}>
                  <Text style={styles.bannerLabel}>{tr('closestNow')}</Text>
                  <Text style={styles.bannerTitle} numberOfLines={1}>
                    {closest.name}
                  </Text>
                  <Text style={styles.bannerText}>
                    {tr('awayTapWalk', {
                      distance: formatDistance(distanceMetres(here!.coords, closest)),
                    })}
                  </Text>
                </View>
                <View style={styles.bannerArrow}>
                  <ChevronRight size={20} color={t.colors.onBrand} />
                </View>
              </GradientView>
            </PressCard>
          </FadeInUp>
        )}

        <FadeInUp index={0}>
          <View style={styles.actions}>
            <Action
              gradient={t.gradients.saffron}
              icon={<MapIcon size={22} color={t.colors.onBrand} />}
              title={tr('actionMap')}
              body={tr('actionMapBody')}
              onPress={() => router.push('/map')}
            />
            <Action
              gradient={t.gradients.teal}
              icon={<Landmark size={22} color={t.colors.onBrand} />}
              title={tr('actionTourist')}
              body={tr('actionTouristBody')}
              onPress={() => router.push('/tourist')}
            />
            <Action
              gradient={t.gradients.violet}
              icon={<ScanLine size={22} color={t.colors.onBrand} />}
              title={tr('actionScan')}
              body={tr('actionScanBody')}
              onPress={() => router.push('/scan')}
            />
            <Action
              gradient={t.gradients.sky}
              icon={<CloudDownload size={22} color={t.colors.onBrand} />}
              title={tr('actionOffline')}
              body={tr('actionOfflineBody')}
              onPress={() => router.push('/offline')}
            />
          </View>
        </FadeInUp>

        <FadeInUp index={1}>
          <SectionHeader
            title={here ? tr('nearestToYou') : tr('startExploring')}
            action={tr('seeAll')}
            onPress={() => router.push('/buildings')}
          />
        </FadeInUp>

        {loading && places.length === 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail}>
            <View style={styles.railInner}>
              {[0, 1, 2].map((key) => (
                <View key={key} style={styles.nearCard}>
                  <Shimmer style={styles.nearThumb} />
                  <Shimmer style={styles.nearLine} />
                  <Shimmer style={[styles.nearLine, styles.nearLineShort]} />
                </View>
              ))}
            </View>
          </ScrollView>
        ) : nearby.length === 0 ? (
          <FadeInUp index={2}>
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{tr('homeEmpty')}</Text>
            </View>
          </FadeInUp>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail}>
            <View style={styles.railInner}>
              {nearby.map((place, index) => (
                <FadeInUp key={place.id} index={index}>
                  <NearCard
                    place={place}
                    metres={here ? distanceMetres(here.coords, place) : null}
                    onPress={() => openPlace(place)}
                  />
                </FadeInUp>
              ))}
            </View>
          </ScrollView>
        )}

        <FadeInUp index={2}>
          <SectionHeader title={tr('exploreByCategory')} />
        </FadeInUp>

        <View style={styles.grid}>
          {CATEGORIES.map((entry, index) => (
            <FadeInUp key={entry.value} index={index} style={styles.gridCell}>
              <PressCard
                onPress={() =>
                  router.push({
                    pathname: '/buildings',
                    params: { category: entry.value },
                  })
                }
              >
                {/* The tile is a plain card; the category's colour appears
                    only in its icon — the same colour that marks it on the map
                    and on the printed signboard, used as information rather
                    than as decoration. */}
                <View style={styles.category}>
                  <View
                    style={[
                      styles.categoryIconWrap,
                      { backgroundColor: t.categoryTint(entry.value) },
                    ]}
                  >
                    <CategoryIcon
                      category={entry.value}
                      size={19}
                      color={t.categoryColor(entry.value)}
                    />
                  </View>
                  <Text style={styles.categoryLabel}>{tr(entry.labelKey)}</Text>
                  {/* Muted rather than tinted: at 10.5px a mid-tone amber on
                      white falls under the contrast a number needs. */}
                  <Text style={styles.categoryCount}>
                    {(counts[entry.value] ?? 0) === 1
                      ? tr('placeOne')
                      : tr('placeMany', { n: counts[entry.value] ?? 0 })}
                  </Text>
                </View>
              </PressCard>
            </FadeInUp>
          ))}
        </View>

      </ScrollView>
    </View>
  )
}

function Stat({
  value,
  label,
  loading = false,
}: {
  value: number
  label: string
  loading?: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{loading ? '—' : value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}

function SectionHeader({
  title,
  action,
  onPress,
}: {
  title: string
  action?: string
  onPress?: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && onPress ? (
        <Pressable onPress={onPress} hitSlop={10} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{action}</Text>
          <ChevronRight size={14} color={t.colors.brand} />
        </Pressable>
      ) : null}
    </View>
  )
}

function Action({
  gradient,
  icon,
  title,
  body,
  onPress,
}: {
  gradient: Gradient
  icon: React.ReactNode
  title: string
  body: string
  onPress: () => void
}) {
  const styles = useThemedStyles(makeStyles)

  return (
    <PressCard style={styles.actionCell} onPress={onPress}>
      {/* A white card with one small colour-filled tile on it, rather than
          four full-bleed rainbow panels. Colour here marks which action it is;
          it is not the surface itself. Four saturated tiles competing at equal
          weight was the thing that made this screen read as decorated. */}
      <View style={styles.action}>
        <GradientTile colors={gradient} size={40} radius={13}>
          {icon}
        </GradientTile>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionBody}>{body}</Text>
      </View>
    </PressCard>
  )
}

function NearCard({
  place,
  metres,
  onPress,
}: {
  place: Place
  metres: number | null
  onPress: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const localised = useLocalised()
  return (
    <PressCard onPress={onPress}>
      <View style={styles.nearCard}>
        <GradientView
          colors={place.kind === 'spot' ? t.gradients.saffron : t.categoryGradient(place.category)}
          style={styles.nearThumb}
        >
          {place.coverPhoto ? (
            <CoverImage
              uri={toThumbnailUrl(place.coverPhoto)}
              fallbackUri={place.coverPhoto}
              recyclingKey={place.id}
            />
          ) : (
            <CategoryIcon category={place.category} size={26} color={t.colors.onBrand} />
          )}
        </GradientView>

        <Text style={styles.nearName} numberOfLines={2}>
          {localised(place.name, place.nameHi)}
        </Text>

        {metres !== null ? (
          <View style={styles.nearMeta}>
            <Footprints size={12} color={t.colors.textMuted} />
            <Text style={styles.nearMetaText}>{formatDistance(metres)}</Text>
          </View>
        ) : (
          <Text style={styles.nearMetaText} numberOfLines={1}>
            {place.kind === 'spot' ? tr('heritageSite') : (place.category ?? tr('onCampusPlace'))}
          </Text>
        )}
      </View>
    </PressCard>
  )
}

const NEAR_WIDTH = 158

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  content: { paddingBottom: spacing.xxl },

  hero: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl + spacing.xl,
    borderBottomLeftRadius: radius.xxl,
    borderBottomRightRadius: radius.xxl,
    overflow: 'hidden',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
  },
  live: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  liveHalo: {
    position: 'absolute',
    left: 0,
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#7FD293' },
  liveCore: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#7FD293' },
  liveText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.82)',
  },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  greeting: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13.5,
    color: 'rgba(255,255,255,0.74)',
    marginTop: spacing.xl,
  },
  heroTitle: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
    color: t.colors.onBrand,
    marginTop: 3,
  },
  heroSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.68)',
    marginTop: 5,
  },

  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xl,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.24)',
    paddingVertical: spacing.md + 2,
  },
  stat: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.18)' },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: -0.5,
    color: t.colors.onBrand,
    // Numbers that change as data loads must not shift the labels under them.
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10.5,
    letterSpacing: 0.2,
    color: 'rgba(255,255,255,0.68)',
    marginTop: 2,
  },

  searchLift: { paddingHorizontal: spacing.lg, marginTop: -28 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: 52,
    paddingHorizontal: spacing.lg,
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    ...t.shadow.lift,
  },
  searchText: { fontFamily: fonts.body, fontSize: 14, color: t.colors.textMuted },

  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  actionCell: { width: '47.6%', flexGrow: 1 },
  action: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    padding: spacing.md,
    paddingTop: spacing.md + 2,
    gap: 3,
    minHeight: 112,
    ...t.shadow.soft,
  },
  actionTitle: {
    fontFamily: fonts.heading,
    fontSize: 14.5,
    letterSpacing: -0.2,
    color: t.colors.text,
    marginTop: spacing.sm,
  },
  actionBody: { fontFamily: fonts.body, fontSize: 11.5, color: t.colors.textMuted },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    letterSpacing: -0.3,
    color: t.colors.text,
  },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionActionText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: t.colors.brand },

  rail: { flexGrow: 0 },
  railInner: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    // Room for the card shadows, which a tight ScrollView would clip.
    paddingVertical: spacing.xs,
  },
  nearCard: {
    width: NEAR_WIDTH,
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...t.shadow.soft,
  },
  nearThumb: {
    height: 74,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearName: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: t.colors.text, minHeight: 34 },
  nearMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nearMetaText: { fontFamily: fonts.body, fontSize: 11.5, color: t.colors.textMuted },
  nearLine: { height: 11, borderRadius: 6 },
  nearLineShort: { width: '55%' },

  empty: {
    marginHorizontal: spacing.lg,
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...t.shadow.soft,
  },
  emptyText: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: t.colors.textMuted },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  gridCell: { width: '30.6%', flexGrow: 1 },
  category: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 2,
    ...t.shadow.soft,
  },
  categoryIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  categoryLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 12.5,
    color: t.colors.text,
    textAlign: 'center',
  },
  categoryCount: { fontFamily: fonts.bodyMedium, fontSize: 10.5, color: t.colors.textMuted },

  banner: { marginHorizontal: spacing.lg, marginTop: spacing.lg },
  bannerFill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.xl,
    overflow: 'hidden',
    padding: spacing.lg,
    ...t.shadow.lift,
  },
  bannerIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBody: { flex: 1 },
  bannerLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.6)',
  },
  bannerTitle: { fontFamily: fonts.heading, fontSize: 16, color: t.colors.onBrand, marginTop: 1 },
  bannerText: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.76)',
    marginTop: 3,
  },
  bannerArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
