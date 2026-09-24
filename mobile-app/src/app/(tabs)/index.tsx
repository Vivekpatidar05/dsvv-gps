import { useEffect, useMemo, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import {
  ArrowRight,
  CloudDownload,
  Headphones,
  Landmark,
  LifeBuoy,
  Map as MapIcon,
  Navigation,
  Rotate3d,
  Route,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { hasCampusTour, openCampusTour } from '@/lib/campus-tour'
import { useOffline } from '@/lib/net-status'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { toThumbnailUrl } from '@/lib/details'
import { fonts, text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { categoryKey, useI18n, useLocalised } from '@/lib/i18n'
import { CoverImage } from '@/components/ui/CoverImage'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { FadeInUp, PressCard } from '@/components/ui/Motion'
import { Shimmer } from '@/components/ui/Shimmer'
import { CampusHeader } from '@/components/ui/CampusHeader'
import { CollapsingHeaderScrollView } from '@/components/ui/CollapsingHeader'
import { HeroCarousel, heroPlaces } from '@/components/home/HeroCarousel'
import { OfflineNotice } from '@/components/OfflineNotice'
import type { Place } from '@/lib/places'

/** How many cards "Worth discovering" carries. */
const DISCOVERY_COUNT = 5
const RAIL_GAP = 12
const PAGE_MARGIN = 22

export default function HomeScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr, lang } = useI18n()
  const localised = useLocalised()
  const { places, loading, refreshing, error, stale, cachedAt, reload } = usePlaces()
  const [here, setHere] = useState<Location.LocationObject | null>(null)
  const offline = useOffline()
  const [tourFailed, setTourFailed] = useState(false)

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

  const discoveries = useMemo(() => {
    // Whatever the hero already shows is left out: two cards for the same
    // building on one screen is a card that could have been somewhere else.
    const { welcome, rest } = heroPlaces(places)
    const featured = new Set([welcome, ...rest].map((place) => place?.id))
    // A card with a photograph before one with only an icon; within each,
    // temples, then heritage spots, then everything else.
    const rank = (place: Place) =>
      (place.coverPhoto ? 0 : 3) +
      (place.category === 'temple' ? 0 : place.kind === 'spot' ? 1 : 2)
    return places
      .filter((place) => place.slug && !featured.has(place.id))
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, DISCOVERY_COUNT)
  }, [places])
  // The next card shows at the right edge, which is what tells a visitor the
  // row moves. Capped so a tablet does not get cards as wide as a phone.
  const { width } = useWindowDimensions()
  const cardWidth = Math.min(Math.round((width - PAGE_MARGIN * 2) * 0.64), 300)
  const closest = useMemo(
    () =>
      here
        ? places
            .filter((place) => place.slug)
            .sort((a, b) => distanceMetres(here.coords, a) - distanceMetres(here.coords, b))[0]
        : null,
    [places, here],
  )

  function openPlace(place: Place) {
    if (place.slug)
      router.push({
        pathname: place.kind === 'spot' ? '/spot/[slug]' : '/building/[slug]',
        params: { slug: place.slug },
      })
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <CollapsingHeaderScrollView
        header={<CampusHeader />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={t.colors.accent} />
        }
      >
        <HeroCarousel places={places} />
        <View style={styles.body}>
          <Pressable
            style={styles.search}
            onPress={() => router.push('/buildings')}
            accessibilityRole="button"
            accessibilityLabel={tr('searchHome')}
          >
            <Search size={19} color={t.colors.accent} />
            <Text style={styles.searchText}>{tr('searchHome')}</Text>
            <SlidersHorizontal size={16} color={t.colors.textMuted} />
          </Pressable>
          <View style={styles.actions}>
            {/* Scan lives in the header on every campus screen and Offline has
                its own card further down, so neither needs a tile. Help sits
                in the first screenful, where someone lost looks first. */}
            <QuickAction
              icon={MapIcon}
              label={tr('actionMap')}
              onPress={() => router.push('/map')}
            />
            <QuickAction
              icon={Route}
              label={tr('actionPlan')}
              onPress={() => router.push('/plan')}
            />
            <QuickAction
              icon={Landmark}
              label={tr('actionTourist')}
              onPress={() => router.push('/tourist')}
            />
            <QuickAction
              icon={LifeBuoy}
              label={tr('actionHelp')}
              onPress={() => router.push('/help')}
            />
          </View>
          {stale && <OfflineNotice cachedAt={cachedAt} />}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{tr('worthDiscovering')}</Text>
            <Pressable
              style={styles.viewAll}
              onPress={() => router.push('/buildings')}
              accessibilityRole="button"
            >
              <Text style={styles.link}>{tr('seeAll')}</Text>
              <ArrowRight size={13} color={t.colors.accent} />
            </Pressable>
          </View>
        </View>
        {loading && discoveries.length === 0 ? (
          <View style={styles.rail}>
            <Shimmer style={[styles.skeleton, { width: cardWidth }]} />
            <Shimmer style={[styles.skeleton, { width: cardWidth }]} />
          </View>
        ) : error && discoveries.length === 0 ? (
          <Pressable onPress={reload} accessibilityRole="button" style={styles.body}>
            <Text style={styles.notice}>
              {error} {tr('tapToRetry')}
            </Text>
          </Pressable>
        ) : discoveries.length === 0 ? (
          <View style={styles.body}>
            <Text style={styles.notice}>{tr('homeEmpty')}</Text>
          </View>
        ) : (
          // Full width, outside the page margin, so a card slides out past the
          // edge of the screen rather than being cut off 22 points short of it.
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={cardWidth + RAIL_GAP}
            snapToAlignment="start"
            contentContainerStyle={styles.rail}
          >
            {discoveries.map((place) => (
              <View key={place.id} style={{ width: cardWidth }}>
                <Story place={place} onPress={() => openPlace(place)} />
              </View>
            ))}
          </ScrollView>
        )}
        <View style={styles.body}>
          <Feature
            icon={Headphones}
            title={tr('guideStory')}
            body={tr('guideStoryBody')}
            onPress={() => router.push('/tourist')}
          />
          <Feature
            icon={Users}
            title={tr('groupTitle')}
            body={tr('groupMoreBody')}
            onPress={() => router.push('/group')}
          />
          <Feature
            icon={CloudDownload}
            title={tr('campusOfflineTitle')}
            body={tr('campusOfflineBody')}
            onPress={() => router.push('/offline')}
          />
          {hasCampusTour && (
            <Feature
              icon={Rotate3d}
              title={tr('actionTour')}
              body={
                offline
                  ? tr('actionTourOffline')
                  : tourFailed
                    ? tr('tourFailed')
                    : tr('actionTourBody')
              }
              disabled={offline}
              onPress={() => {
                void openCampusTour(lang, { toolbar: t.colors.bg, controls: t.colors.text }).then(
                  (opened) => setTourFailed(!opened),
                )
              }}
            />
          )}
          {closest && here && (
            <Feature
              icon={Navigation}
              title={localised(closest.name, closest.nameHi) ?? closest.name}
              body={tr('awayTapWalk', {
                distance: formatDistance(distanceMetres(here.coords, closest)),
              })}
              onPress={() =>
                router.push({
                  pathname: '/navigate',
                  params: {
                    lat: String(closest.latitude),
                    lng: String(closest.longitude),
                    name: localised(closest.name, closest.nameHi),
                    id: closest.id,
                    kind: closest.kind,
                  },
                })
              }
            />
          )}
        </View>
      </CollapsingHeaderScrollView>
    </SafeAreaView>
  )
}

function QuickAction({
  icon: Icon,
  label,
  onPress,
}: {
  icon: typeof MapIcon
  label: string
  onPress: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable style={styles.action} onPress={onPress} accessibilityRole="button">
      <View style={styles.actionIcon}>
        <Icon size={22} color={t.colors.accent} strokeWidth={1.6} />
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  )
}

function Story({ place, onPress }: { place: Place; onPress: () => void }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const cat = categoryKey(place.category)
  return (
    <FadeInUp style={styles.storyFill}>
      <PressCard style={[styles.story, styles.storyFill]} onPress={onPress}>
        <View style={styles.storyPhoto}>
          {place.coverPhoto ? (
            <CoverImage uri={toThumbnailUrl(place.coverPhoto)} fallbackUri={place.coverPhoto} />
          ) : (
            <CategoryIcon category={place.category} size={36} color={t.colors.accent} />
          )}
        </View>
        <View style={styles.storyCopy}>
          <Text style={styles.storyCategory} numberOfLines={1}>
            {cat ? tr(cat) : tr('placeWord')}
          </Text>
          <Text style={styles.storyName} numberOfLines={2}>
            {localised(place.name, place.nameHi)}
          </Text>
          <View style={styles.storyFoot}>
            <Text style={styles.storyDesc} numberOfLines={2}>
              {localised(place.shortDesc, place.shortDescHi) || tr('onCampusPlace')}
            </Text>
            <ArrowRight size={14} color={t.colors.accent} style={styles.storyArrow} />
          </View>
        </View>
      </PressCard>
    </FadeInUp>
  )
}

function Feature({
  icon: Icon,
  title,
  body,
  onPress,
  disabled = false,
}: {
  icon: typeof MapIcon
  title: string
  body: string
  onPress: () => void
  disabled?: boolean
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      style={[styles.feature, disabled && { opacity: 0.5 }]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <Icon size={24} color={t.colors.accent} strokeWidth={1.6} />
      <View style={styles.featureCopy}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureBody}>{body}</Text>
      </View>
      <ArrowRight size={16} color={t.colors.accent} />
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    content: { paddingBottom: 26 },
    body: { paddingHorizontal: PAGE_MARGIN },
    search: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      paddingHorizontal: 15,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 15,
      marginTop: 17,
      marginBottom: 19,
    },
    searchText: { ...text.body, color: t.colors.textMuted, flex: 1 },
    actions: { flexDirection: 'row', gap: 8, marginBottom: 22 },
    action: { flex: 1, alignItems: 'center', gap: 8, minHeight: 70 },
    actionIcon: {
      width: 60,
      height: 47,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 15,
      backgroundColor: t.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionLabel: { ...text.caption, color: t.colors.textMuted, textAlign: 'center' },
    section: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginBottom: 10,
    },
    sectionTitle: { ...text.h2, color: t.colors.text, flex: 1 },
    viewAll: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
    link: { ...text.smallMd, color: t.colors.accent },
    // Every card is stretched to the height of the tallest. The fixed text
    // slots below make them equal at the default font size; the stretch keeps
    // them equal when something still differs — a large system font size, or
    // a Hindi name set in the phone's own Devanagari face.
    rail: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: RAIL_GAP,
      paddingHorizontal: PAGE_MARGIN,
    },
    storyFill: { flex: 1 },
    story: {
      borderRadius: 17,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: t.colors.border,
      backgroundColor: t.colors.surface,
    },
    storyPhoto: {
      height: 112,
      backgroundColor: t.colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    storyCopy: { flex: 1, padding: 12 },
    storyCategory: { ...text.overline, color: t.colors.accent },
    storyName: {
      ...text.display,
      fontSize: 21,
      lineHeight: 28,
      color: t.colors.text,
      marginTop: 6,
      marginBottom: 8,
      // Two lines at this leading, whether the name fills them or not, so
      // every card in the row keeps its description on the same baseline.
      // Three were needed when two cards split the width; at two-thirds of
      // the screen no place name on campus runs past two.
      minHeight: 56,
    },
    // Pinned to the bottom of the card, so the descriptions line up across
    // the row even if a card has been stretched taller than its own content.
    storyFoot: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: 'auto' },
    // Always two lines' room. A one-line description ("Boys hostel with 50
    // rooms") beside a two-line one made one card 19 points shorter than its
    // neighbour, which is what left the row ragged.
    storyDesc: { ...text.small, color: t.colors.textMuted, flex: 1, minHeight: 38 },
    // Centred on the first line of the description (19 − 14 = 5, halved),
    // so the arrow sits in the same place on every card.
    storyArrow: { marginTop: 2.5 },
    feature: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 13,
      backgroundColor: t.colors.brandSoft,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 16,
      padding: 17,
      marginTop: 20,
    },
    featureCopy: { flex: 1 },
    featureTitle: { ...text.bodyMd, color: t.colors.text },
    featureBody: { ...text.small, color: t.colors.textMuted, marginTop: 4 },
    // The card's own height at the default font size: 2 + 112 + 12 + 15 + 6
    // + 56 + 8 + 38 + 12. A placeholder that is a different size makes the
    // screen jump when the real cards arrive.
    skeleton: { height: 261, borderRadius: 17 },
    notice: {
      fontFamily: fonts.body,
      fontSize: 13,
      lineHeight: 20,
      color: t.colors.textMuted,
      paddingVertical: 20,
    },
  })
