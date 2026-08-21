import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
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
import {
  colors,
  fonts,
  glyphFor,
  gradientFor,
  gradients,
  radius,
  shadow,
  spacing,
  type Gradient,
} from '@/lib/theme'
import { GradientTile, GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'
import { FadeInUp, PressCard, Pulse } from '@/components/ui/Motion'
import { Shimmer } from '@/components/ui/Shimmer'
import type { Place } from '@/lib/places'

const CATEGORIES: { value: string; label: string; gradient: Gradient }[] = [
  { value: 'academic', label: 'Academic', gradient: gradients.teal },
  { value: 'hostel', label: 'Hostels', gradient: gradients.hostel },
  { value: 'temple', label: 'Temples', gradient: gradients.clay },
  { value: 'admin', label: 'Admin', gradient: gradients.sky },
  { value: 'sports', label: 'Sports', gradient: gradients.leaf },
  { value: 'facility', label: 'Facilities', gradient: gradients.violet },
]

/** Morning, afternoon or evening — a small sign the app knows you are here now. */
function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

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
  const router = useRouter()
  const { places, loading } = usePlaces()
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
      >
        <GradientView colors={gradients.brand} style={styles.hero}>
          {/* Two soft discs behind the text. A flat gradient panel reads as a
              coloured rectangle; these give it depth without an image. */}
          <View style={[styles.blob, styles.blobOne]} />
          <View style={[styles.blob, styles.blobTwo]} />

          <SafeAreaView edges={['top']}>
            <View style={styles.heroTop}>
              <View style={styles.live}>
                <Pulse style={styles.liveHalo}>
                  <View style={styles.liveDot} />
                </Pulse>
                <View style={styles.liveCore} />
                <Text style={styles.liveText}>
                  {here ? 'On campus' : 'Campus guide'}
                </Text>
              </View>

              <Pressable
                style={styles.iconButton}
                onPress={() => router.push('/about')}
                accessibilityLabel="About this app"
              >
                <Info size={18} color={colors.white} />
              </Pressable>
            </View>

            <Text style={styles.greeting}>{greeting()}</Text>
            <Text style={styles.heroTitle}>Welcome to DSVV</Text>
            <Text style={styles.heroSub}>
              Dev Sanskriti Vishwavidyalaya · Haridwar
            </Text>

            <View style={styles.stats}>
              <Stat value={buildings.length} label="Buildings" loading={loading} />
              <View style={styles.statDivider} />
              <Stat value={spots.length} label="Heritage sites" loading={loading} />
              <View style={styles.statDivider} />
              <Stat value={93} label="Acres" />
            </View>
          </SafeAreaView>
        </GradientView>

        <View style={styles.searchLift}>
          <Pressable
            style={styles.search}
            onPress={() => router.push('/buildings')}
            accessibilityRole="search"
            accessibilityLabel="Search the campus"
          >
            <Search size={18} color={colors.muted} />
            <Text style={styles.searchText}>Search any building or temple…</Text>
          </Pressable>
        </View>

        <FadeInUp index={0}>
          <View style={styles.actions}>
            <Action
              gradient={gradients.saffron}
              icon={<MapIcon size={22} color={colors.white} />}
              title="Campus map"
              body="Every place, pinned"
              onPress={() => router.push('/map')}
            />
            <Action
              gradient={gradients.teal}
              icon={<Landmark size={22} color={colors.white} />}
              title="Tourist trail"
              body="Temples & heritage"
              onPress={() => router.push('/tourist')}
            />
            <Action
              gradient={gradients.violet}
              icon={<ScanLine size={22} color={colors.white} />}
              title="Scan a QR"
              body="Gates & signboards"
              onPress={() => router.push('/scan')}
            />
            <Action
              gradient={gradients.sky}
              icon={<CloudDownload size={22} color={colors.white} />}
              title="Go offline"
              body="Save the map"
              onPress={() => router.push('/offline')}
            />
          </View>
        </FadeInUp>

        <FadeInUp index={1}>
          <SectionHeader
            title={here ? 'Nearest to you' : 'Start exploring'}
            action="See all"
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
              <Text style={styles.emptyText}>
                Places appear here once they are added in the admin dashboard.
              </Text>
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
          <SectionHeader title="Explore by category" />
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
                <GradientView colors={entry.gradient} style={styles.category}>
                  <Text style={styles.categoryGlyph}>{glyphFor(entry.value)}</Text>
                  <Text style={styles.categoryLabel}>{entry.label}</Text>
                  <Text style={styles.categoryCount}>
                    {counts[entry.value] ?? 0}{' '}
                    {(counts[entry.value] ?? 0) === 1 ? 'place' : 'places'}
                  </Text>
                </GradientView>
              </PressCard>
            </FadeInUp>
          ))}
        </View>

        {closest && (
          <FadeInUp index={3}>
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
              <GradientView colors={gradients.night} style={styles.bannerFill}>
                <View style={styles.bannerIcon}>
                  <Navigation size={18} color={colors.white} />
                </View>
                <View style={styles.bannerBody}>
                  <Text style={styles.bannerLabel}>Closest to you right now</Text>
                  <Text style={styles.bannerTitle} numberOfLines={1}>
                    {closest.name}
                  </Text>
                  <Text style={styles.bannerText}>
                    {formatDistance(distanceMetres(here!.coords, closest))} away · tap to walk
                    there
                  </Text>
                </View>
                <View style={styles.bannerArrow}>
                  <ChevronRight size={20} color={colors.white} />
                </View>
              </GradientView>
            </PressCard>
          </FadeInUp>
        )}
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
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && onPress ? (
        <Pressable onPress={onPress} hitSlop={10} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{action}</Text>
          <ChevronRight size={14} color={colors.indigo2} />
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
  return (
    <PressCard style={styles.actionCell} onPress={onPress}>
      <View style={styles.action}>
        <GradientTile colors={gradient} size={44} radius={15}>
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
  return (
    <PressCard onPress={onPress}>
      <View style={styles.nearCard}>
        <GradientView
          colors={place.kind === 'spot' ? gradients.saffron : gradientFor(place.category)}
          style={styles.nearThumb}
        >
          {place.coverPhoto ? (
            <CoverImage
              uri={toThumbnailUrl(place.coverPhoto)}
              fallbackUri={place.coverPhoto}
              recyclingKey={place.id}
            />
          ) : (
            <Text style={styles.nearGlyph}>{glyphFor(place.category)}</Text>
          )}
        </GradientView>

        <Text style={styles.nearName} numberOfLines={2}>
          {place.name}
        </Text>

        {metres !== null ? (
          <View style={styles.nearMeta}>
            <Footprints size={12} color={colors.muted} />
            <Text style={styles.nearMetaText}>{formatDistance(metres)}</Text>
          </View>
        ) : (
          <Text style={styles.nearMetaText} numberOfLines={1}>
            {place.kind === 'spot' ? 'Heritage site' : (place.category ?? 'On campus')}
          </Text>
        )}
      </View>
    </PressCard>
  )
}

const NEAR_WIDTH = 158

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingBottom: spacing.xxl },

  hero: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl + spacing.lg,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF' },
  blobOne: { width: 200, height: 200, top: -70, right: -50, opacity: 0.08 },
  blobTwo: { width: 130, height: 130, bottom: -40, left: -30, opacity: 0.06 },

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
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  greeting: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.72)',
    marginTop: spacing.lg,
  },
  heroTitle: {
    fontFamily: fonts.heading,
    fontSize: 30,
    lineHeight: 36,
    color: colors.white,
    marginTop: 2,
  },
  heroSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 3,
  },

  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xl,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
  },
  stat: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.18)' },
  statValue: { fontFamily: fonts.heading, fontSize: 20, color: colors.white },
  statLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 1,
  },

  searchLift: { paddingHorizontal: spacing.lg, marginTop: -26 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: 52,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    ...shadow.lift,
  },
  searchText: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },

  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  actionCell: { width: '47.6%', flexGrow: 1 },
  action: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadow.soft,
  },
  actionTitle: { fontFamily: fonts.heading, fontSize: 14.5, color: colors.ink },
  actionBody: { fontFamily: fonts.body, fontSize: 11.5, color: colors.muted },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 17, color: colors.ink },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionActionText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.indigo2 },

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
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadow.soft,
  },
  nearThumb: {
    height: 74,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearGlyph: { fontSize: 26 },
  nearName: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: colors.ink, minHeight: 34 },
  nearMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nearMetaText: { fontFamily: fonts.body, fontSize: 11.5, color: colors.muted },
  nearLine: { height: 11, borderRadius: 6 },
  nearLineShort: { width: '55%' },

  empty: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadow.soft,
  },
  emptyText: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.muted },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  gridCell: { width: '30.6%', flexGrow: 1 },
  category: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 3,
    ...shadow.soft,
  },
  categoryGlyph: { fontSize: 22 },
  categoryLabel: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.white },
  categoryCount: { fontFamily: fonts.body, fontSize: 10.5, color: 'rgba(255,255,255,0.78)' },

  banner: { marginHorizontal: spacing.lg, marginTop: spacing.xl },
  bannerFill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.xl,
    overflow: 'hidden',
    padding: spacing.lg,
    ...shadow.lift,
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
  bannerTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.white, marginTop: 1 },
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
