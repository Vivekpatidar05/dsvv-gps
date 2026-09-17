import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import {
  ArrowRight,
  CloudDownload,
  Headphones,
  Landmark,
  Map as MapIcon,
  MapPin,
  Navigation,
  Rotate3d,
  ScanLine,
  Search,
  SlidersHorizontal,
} from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { hasCampusTour, openCampusTour } from '@/lib/campus-tour'
import { useOffline } from '@/lib/net-status'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { toThumbnailUrl } from '@/lib/details'
import { fonts, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { categoryKey, useI18n, useLocalised } from '@/lib/i18n'
import { CoverImage } from '@/components/ui/CoverImage'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { FadeInUp, PressCard } from '@/components/ui/Motion'
import { Shimmer } from '@/components/ui/Shimmer'
import { CampusHeader } from '@/components/ui/CampusHeader'
import { CampusPhoto } from '@/components/ui/CampusPhoto'
import { GradientView } from '@/components/ui/Gradient'
import { SavePlaceButton } from '@/components/ui/SavePlaceButton'
import { OfflineNotice } from '@/components/OfflineNotice'
import type { Place } from '@/lib/places'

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
    const listed = places.filter((place) => place.slug)
    return [...listed]
      .sort((a, b) => {
        const priority = (place: Place) =>
          place.category === 'temple' ? 0 : place.kind === 'spot' ? 1 : 2
        return priority(a) - priority(b)
      })
      .slice(0, 2)
  }, [places])
  const heroPlace = places.find((place) => place.slug && /mahakal/i.test(place.name))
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
      <CampusHeader />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={t.colors.accent} />
        }
      >
        <View style={styles.hero}>
          <CampusPhoto />
          <GradientView
            colors={['rgba(16,23,18,0.05)', 'rgba(16,23,18,0.96)']}
            direction="vertical"
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.location}>
            <MapPin size={11} color={t.colors.white} />
            <Text style={styles.locationText}>{tr('campusLocation')}</Text>
          </View>
          {heroPlace && <SavePlaceButton place={heroPlace} overPhoto style={styles.heroSave} />}
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrowPhoto}>{tr('discoveryGreeting')}</Text>
            <Text style={styles.heroTitle}>{tr('discoveryTitle')}</Text>
            <View style={styles.heroLine}>
              <Text style={styles.heroBody}>{tr('discoveryBody')}</Text>
              <Pressable
                style={styles.heroArrow}
                accessibilityRole="button"
                accessibilityLabel={
                  heroPlace
                    ? `${tr('details')}: ${localised(heroPlace.name, heroPlace.nameHi)}`
                    : tr('campusExplore')
                }
                onPress={() => (heroPlace ? openPlace(heroPlace) : router.push('/map'))}
              >
                <ArrowRight size={21} color="#282013" />
              </Pressable>
            </View>
          </View>
        </View>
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
            <QuickAction
              icon={MapIcon}
              label={tr('actionMap')}
              onPress={() => router.push('/map')}
            />
            <QuickAction
              icon={Landmark}
              label={tr('actionTourist')}
              onPress={() => router.push('/tourist')}
            />
            <QuickAction
              icon={ScanLine}
              label={tr('actionScan')}
              onPress={() => router.push('/scan')}
            />
            <QuickAction
              icon={CloudDownload}
              label={tr('actionOffline')}
              onPress={() => router.push('/offline')}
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
          {loading && discoveries.length === 0 ? (
            <View style={styles.stories}>
              <Shimmer style={styles.skeleton} />
              <Shimmer style={styles.skeleton} />
            </View>
          ) : error && discoveries.length === 0 ? (
            <Pressable onPress={reload} accessibilityRole="button">
              <Text style={styles.notice}>
                {error} {tr('tapToRetry')}
              </Text>
            </Pressable>
          ) : discoveries.length === 0 ? (
            <Text style={styles.notice}>{tr('homeEmpty')}</Text>
          ) : (
            <View style={styles.stories}>
              {discoveries.map((place) => (
                <View key={place.id} style={styles.storyWrap}>
                  <Story place={place} onPress={() => openPlace(place)} />
                </View>
              ))}
            </View>
          )}
          <Feature
            icon={Headphones}
            title={tr('guideStory')}
            body={tr('guideStoryBody')}
            onPress={() => router.push('/tourist')}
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
                  },
                })
              }
            />
          )}
        </View>
      </ScrollView>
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
    <FadeInUp>
      <PressCard style={styles.story} onPress={onPress}>
        <View style={styles.storyPhoto}>
          {place.coverPhoto ? (
            <CoverImage uri={toThumbnailUrl(place.coverPhoto)} fallbackUri={place.coverPhoto} />
          ) : (
            <CategoryIcon category={place.category} size={36} color={t.colors.accent} />
          )}
        </View>
        <View style={styles.storyCopy}>
          <Text style={styles.storyCategory}>{cat ? tr(cat) : tr('placeWord')}</Text>
          <Text style={styles.storyName} numberOfLines={3}>
            {localised(place.name, place.nameHi)}
          </Text>
          <View style={styles.storyFoot}>
            <Text style={styles.storyDesc} numberOfLines={2}>
              {localised(place.shortDesc, place.shortDescHi) || tr('onCampusPlace')}
            </Text>
            <ArrowRight size={14} color={t.colors.accent} />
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
    body: { paddingHorizontal: 22 },
    hero: {
      height: 338,
      marginHorizontal: 12,
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: t.colors.surfaceAlt,
    },
    location: {
      position: 'absolute',
      top: 18,
      left: 18,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 7,
      backgroundColor: 'rgba(19,35,25,0.65)',
      borderWidth: 1,
      borderColor: 'rgba(247,239,207,0.22)',
      borderRadius: 25,
    },
    locationText: {
      fontFamily: fonts.bodyMedium,
      fontSize: 8,
      letterSpacing: 1.2,
      color: t.colors.white,
    },
    heroSave: { position: 'absolute', right: 16, top: 14 },
    heroCopy: { position: 'absolute', bottom: 22, left: 23, right: 23 },
    eyebrowPhoto: { fontFamily: fonts.bodySemi, fontSize: 8, letterSpacing: 1.4, color: '#E5CEA2' },
    heroTitle: {
      fontFamily: fonts.display,
      fontSize: 35,
      lineHeight: 39,
      letterSpacing: -0.6,
      color: '#FFF8E7',
      marginTop: 11,
      marginBottom: 16,
    },
    heroLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    heroBody: { fontFamily: fonts.body, fontSize: 11, lineHeight: 17, color: '#DFDFD0', flex: 1 },
    heroArrow: {
      width: 45,
      height: 45,
      borderRadius: 23,
      backgroundColor: '#DEC28E',
      alignItems: 'center',
      justifyContent: 'center',
    },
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
    searchText: { fontFamily: fonts.body, fontSize: 12, color: t.colors.textMuted, flex: 1 },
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
    actionLabel: {
      fontFamily: fonts.body,
      fontSize: 10,
      color: t.colors.textMuted,
      textAlign: 'center',
    },
    section: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginBottom: 10,
    },
    sectionTitle: {
      fontFamily: fonts.heading,
      fontSize: 18,
      letterSpacing: -0.4,
      color: t.colors.text,
      flex: 1,
    },
    viewAll: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
    link: { fontFamily: fonts.body, fontSize: 10, color: t.colors.accent },
    stories: { flexDirection: 'row', gap: 12 },
    storyWrap: { flex: 1, minWidth: 0 },
    story: {
      borderRadius: 17,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: t.colors.border,
      backgroundColor: t.colors.surface,
    },
    storyPhoto: {
      height: 122,
      backgroundColor: t.colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    storyCopy: { padding: 12 },
    storyCategory: {
      fontFamily: fonts.bodySemi,
      fontSize: 8,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: t.colors.accent,
    },
    storyName: {
      fontFamily: fonts.display,
      fontSize: 21,
      lineHeight: 25,
      color: t.colors.text,
      marginTop: 7,
      marginBottom: 9,
      minHeight: 50,
    },
    storyFoot: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    storyDesc: {
      fontFamily: fonts.body,
      fontSize: 9,
      lineHeight: 14,
      color: t.colors.textMuted,
      flex: 1,
    },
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
    featureTitle: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      lineHeight: 18,
      color: t.colors.text,
    },
    featureBody: {
      fontFamily: fonts.body,
      fontSize: 10,
      lineHeight: 16,
      color: t.colors.textMuted,
      marginTop: 5,
    },
    skeleton: { height: 230, flex: 1, borderRadius: 17 },
    notice: {
      fontFamily: fonts.body,
      fontSize: 13,
      lineHeight: 20,
      color: t.colors.textMuted,
      paddingVertical: 20,
    },
  })
