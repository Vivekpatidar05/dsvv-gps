import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ArrowRight, MapPin } from 'lucide-react-native'
import { CampusPhoto } from '@/components/ui/CampusPhoto'
import { CoverImage } from '@/components/ui/CoverImage'
import { GradientView } from '@/components/ui/Gradient'
import { SavePlaceButton } from '@/components/ui/SavePlaceButton'
import { categoryKey, useI18n, useLocalised } from '@/lib/i18n'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { text, type Theme } from '@/lib/theme'
import type { Place } from '@/lib/places'
import shriramPhoto from '../../../assets/images/campus-shriram.webp'

/**
 * The home screen's opening photograph, which changes.
 *
 * The welcome, then places on campus, up to three slides. It is the same card
 * the screen has always had — same height, same scrim, same type, same round
 * action in the corner — and only the picture and the words inside it move.
 *
 * WHY THESE PLACES
 *   Shriram Bhawan opens: most courses are taught there, so it is the
 *   building a visitor is most likely to be looking for. The welcome sits on
 *   its photograph, and the bookmark and arrow on that slide belong to it.
 *   Mahakal Mandir follows, then Patel Bhawan.
 *
 *   A hero photograph is displayed about 1080 pixels wide on a modern handset,
 *   and most cover photos in the database are list thumbnails — five are under
 *   250 pixels across, fine in a row and unusable filling half a screen. So
 *   after the welcome a slug is skipped until it has a cover photograph of its
 *   own. Patel Bhawan has none yet; it becomes the third slide by itself the
 *   day one is uploaded, with no change to this file. Until then there are
 *   two slides, deliberately: the only other hero-sized photograph is Panini
 *   Hostel's, and it was taken off this card on request. A blurred thumbnail
 *   stretched across the screen would be worse than a shorter rotation.
 *
 * WHY FIVE SECONDS
 *   The headline is set at 33 points in a display serif and the body beneath
 *   it is a full sentence. Reading both takes about three seconds, and a
 *   carousel that moves before its reader has finished is a carousel nobody
 *   reads. Five is slow enough to finish and quick enough that a visitor who
 *   pauses on the home screen sees every slide.
 */

/**
 * Preference order. The first carries the welcome and has its photograph
 * bundled; each after it is skipped until it has a cover photograph.
 */
const HERO_SLUGS = ['shriram-bhawan', 'mahakal-mandir', 'patel-bhawan']

const SLIDE_COUNT = 3
const DWELL_MS = 5000
const FADE_MS = 550
/** After a manual tap, stay put long enough to read before resuming. */
const RESUME_MS = 12000

interface Slide {
  key: string
  /**
   * The database photograph. The welcome has a bundled copy that stands in
   * until this loads, or for good when there is no connection.
   */
  photo: string | null
  eyebrow: string
  title: string
  body: string
  place: Place | null
  open: () => void
}

/**
 * The places the hero shows: the welcome's own place, then the ones with a
 * photograph of their own. Home reads this too, so "Worth discovering" does
 * not repeat a building the visitor has just seen above it.
 */
export function heroPlaces(places: Place[]): { welcome: Place | null; rest: Place[] } {
  const bySlug = new Map(places.filter((p) => p.slug).map((p) => [p.slug as string, p]))
  const [first, ...others] = HERO_SLUGS
  return {
    welcome: bySlug.get(first) ?? null,
    rest: others
      .map((slug) => bySlug.get(slug))
      .filter((place): place is Place => Boolean(place?.coverPhoto))
      .slice(0, SLIDE_COUNT - 1),
  }
}

export function HeroCarousel({ places }: { places: Place[] }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const localised = useLocalised()

  const [index, setIndex] = useState(0)
  const [reduceMotion, setReduceMotion] = useState(false)
  /** True while showing a slide the visitor chose, which earns a longer stay. */
  const [chosen, setChosen] = useState(false)

  useEffect(() => {
    let cancelled = false
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!cancelled) setReduceMotion(enabled)
      })
      .catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    )
    return () => {
      cancelled = true
      subscription.remove()
    }
  }, [])

  const openPlace = useCallback(
    (place: Place) => {
      if (!place.slug) return
      router.push({
        pathname: place.kind === 'spot' ? '/spot/[slug]' : '/building/[slug]',
        params: { slug: place.slug },
      })
    },
    [router],
  )

  const slides = useMemo<Slide[]>(() => {
    const { welcome: welcomePlace, rest: others } = heroPlaces(places)

    // The welcome always shows, with or without a connection: its photograph
    // ships inside the app, and the database copy replaces it when it loads.
    const welcome: Slide = {
      key: 'welcome',
      photo: welcomePlace?.coverPhoto ?? null,
      eyebrow: tr('discoveryGreeting'),
      title: tr('discoveryTitle'),
      body: tr('discoveryBody'),
      place: welcomePlace,
      open: () => (welcomePlace ? openPlace(welcomePlace) : router.push('/map')),
    }

    const rest = others.map((place): Slide => {
      const category = categoryKey(place.category)
      const title = localised(place.name, place.nameHi) ?? place.name
      const description = localised(place.shortDesc, place.shortDescHi)
      return {
        key: place.id,
        photo: place.coverPhoto,
        eyebrow: category ? tr(category) : tr('placeWord'),
        title,
        // Mahakal Mandir's description is its own name. Printed under the
        // headline, that reads as the same words twice.
        body:
          description && description.trim().toLowerCase() !== title.trim().toLowerCase()
            ? description
            : tr('heroPlaceBody'),
        place,
        open: () => openPlace(place),
      }
    })
    return [welcome, ...rest]
  }, [places, tr, localised, openPlace, router])

  // One value per slot rather than per slide: the slides arrive after the
  // first render, and an animation cannot be created mid-transition.
  const fades = useRef(
    Array.from({ length: SLIDE_COUNT }, (_, i) => new Animated.Value(i === 0 ? 1 : 0)),
  ).current

  const safeIndex = index < slides.length ? index : 0

  useEffect(() => {
    if (reduceMotion) {
      fades.forEach((value, i) => value.setValue(i === safeIndex ? 1 : 0))
      return
    }
    const animations = fades.map((value, i) =>
      Animated.timing(value, {
        toValue: i === safeIndex ? 1 : 0,
        duration: FADE_MS,
        useNativeDriver: true,
      }),
    )
    Animated.parallel(animations).start()
  }, [safeIndex, fades, reduceMotion])

  useEffect(() => {
    // Reduced motion means no unprompted movement at all; the dots still work.
    if (reduceMotion || slides.length < 2) return
    const timer = setTimeout(
      () => {
        setChosen(false)
        setIndex((i) => (i + 1) % slides.length)
      },
      chosen ? RESUME_MS : DWELL_MS,
    )
    return () => clearTimeout(timer)
  }, [safeIndex, slides.length, reduceMotion, chosen])

  const show = (next: number) => {
    setChosen(true)
    setIndex(next)
  }

  return (
    <View style={styles.hero}>
      {slides.map((slide, i) => (
        <Animated.View
          key={slide.key}
          style={[StyleSheet.absoluteFill, { opacity: fades[i] }]}
          // A layer at zero opacity still takes touches and is still read
          // aloud; both would come from a slide nobody can see.
          pointerEvents={i === safeIndex ? 'auto' : 'none'}
          accessibilityElementsHidden={i !== safeIndex}
          importantForAccessibility={i === safeIndex ? 'auto' : 'no-hide-descendants'}
        >
          {slide.key === 'welcome' ? (
            <CampusPhoto uri={slide.photo} fallback={shriramPhoto} />
          ) : (
            slide.photo && <CoverImage uri={slide.photo} recyclingKey={slide.key} transition={0} />
          )}
          <GradientView
            colors={t.colors.photoScrim}
            direction="vertical"
            style={StyleSheet.absoluteFill}
          />
          {slide.place && (
            <SavePlaceButton place={slide.place} overPhoto style={styles.heroSave} />
          )}
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrowPhoto} numberOfLines={1}>
              {slide.eyebrow}
            </Text>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {slide.title}
            </Text>
            <View style={styles.heroLine}>
              <Text style={styles.heroBody} numberOfLines={2}>
                {slide.body}
              </Text>
              <Pressable
                style={styles.heroArrow}
                accessibilityRole="button"
                accessibilityLabel={
                  slide.place
                    ? `${tr('details')}: ${slide.title}`
                    : tr('campusExplore')
                }
                onPress={slide.open}
              >
                <ArrowRight size={21} color={t.colors.onPhotoAction} />
              </Pressable>
            </View>
          </View>
        </Animated.View>
      ))}

      {/* Fixed furniture. The campus does not move between slides, and neither
        should the chip that names it. */}
      <View style={styles.location} pointerEvents="none">
        <MapPin size={11} color={t.colors.onPhoto} />
        <Text style={styles.locationText}>{tr('campusLocation')}</Text>
      </View>

      {slides.length > 1 && (
        <View style={styles.dots}>
          {slides.map((slide, i) => (
            <Pressable
              key={slide.key}
              onPress={() => show(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: i === safeIndex }}
              accessibilityLabel={tr('heroShowSlide', { name: slide.title })}
              hitSlop={10}
              style={styles.dotTarget}
            >
              <View style={[styles.dot, i === safeIndex && styles.dotOn]} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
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
      backgroundColor: t.colors.photoChip,
      borderWidth: 1,
      borderColor: t.colors.photoChipBorder,
      borderRadius: 25,
    },
    locationText: { ...text.overline, color: t.colors.onPhoto },
    heroSave: { position: 'absolute', right: 16, top: 14 },
    heroCopy: { position: 'absolute', bottom: 40, left: 23, right: 23 },
    eyebrowPhoto: { ...text.overline, color: t.colors.onPhotoAccent },
    heroTitle: {
      ...text.display,
      fontSize: 33,
      lineHeight: 44,
      color: t.colors.onPhoto,
      marginTop: 10,
      marginBottom: 14,
      // Two lines' worth, whether the name fills them or not. Without it a
      // one-line name sits 44 points lower than the slide before it, and the
      // crossfade turns into the copy jumping up and down.
      minHeight: 88,
    },
    heroLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    heroBody: { ...text.small, color: t.colors.onPhotoMuted, flex: 1 },
    heroArrow: {
      width: 45,
      height: 45,
      borderRadius: 23,
      backgroundColor: t.colors.photoAction,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dots: {
      position: 'absolute',
      bottom: 14,
      left: 23,
      flexDirection: 'row',
      alignItems: 'center',
    },
    // The tap target is the full 24pt; the mark inside it is small.
    dotTarget: { paddingHorizontal: 4, paddingVertical: 9 },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: t.colors.onPhotoMuted,
      opacity: 0.45,
    },
    dotOn: { width: 20, opacity: 1, backgroundColor: t.colors.onPhotoAccent },
  })
