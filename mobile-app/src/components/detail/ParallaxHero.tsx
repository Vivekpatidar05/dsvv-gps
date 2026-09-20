import { useState } from 'react'
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowLeft, Share2 } from 'lucide-react-native'
import { radius, spacing, text } from '@/lib/theme'
import { useI18n } from '@/lib/i18n'
import type { Place } from '@/lib/places'
import { SavePlaceButton } from '@/components/ui/SavePlaceButton'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { IconButton } from '@/components/ui/Button'
import { GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'
import { CategoryIcon } from '@/components/ui/CategoryIcon'

export const HERO_HEIGHT = 258

/**
 * The photographic header of a detail screen.
 *
 * Three behaviours separate this from a static banner:
 *
 * 1. It scrolls at half the speed of the content, so the page reads as a card
 *    sliding over a photograph rather than one long flat surface.
 * 2. When there is more than one photograph, the hero itself is a pager —
 *    the pictures are the most looked-at thing on the screen, so they belong
 *    at the top under the thumb, not behind a tab.
 * 3. Pulling down past the top stretches the photo instead of tearing a gap,
 *    on platforms that overscroll.
 *
 * Every photo is given explicit pixel dimensions rather than an absolute
 * fill. On several handsets expo-image resolved the fill against the image's
 * own aspect ratio instead of the slide, drawing the picture across the top
 * of the hero and leaving the rest empty — the cut-off photos this fixes.
 * A concrete width and height leave the native view nothing to guess.
 */
export function ParallaxHero({
  photos,
  category,
  scrollY,
  onShare,
  place,
}: {
  photos: string[]
  category: string | null
  /** The owning screen's scroll position, for the parallax. */
  scrollY: Animated.Value
  onShare?: () => void
  place?: Place
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { width } = useWindowDimensions()
  const [photoWidth, setPhotoWidth] = useState(width - 24)
  const { t: tr } = useI18n()
  const [page, setPage] = useState(0)

  const translateY = scrollY.interpolate({
    inputRange: [-HERO_HEIGHT, 0, HERO_HEIGHT],
    outputRange: [-HERO_HEIGHT / 2, 0, HERO_HEIGHT * 0.5],
  })
  const scale = scrollY.interpolate({
    inputRange: [-HERO_HEIGHT, 0],
    outputRange: [1.65, 1],
    extrapolateRight: 'clamp',
  })

  return (
    <>
      {/* One header row, not two. The shared CampusHeader used to sit above
        this one, which cost a third of the screen before the photograph and
        put a Scan button on a screen whose whole job is the place you are
        already reading about. */}
      <SafeAreaView edges={['top']}>
        <View style={styles.toprow}>
          <IconButton onPress={() => router.back()} label="Go back" size={42}>
            <ArrowLeft size={19} color={t.colors.text} />
          </IconButton>
          <Text style={styles.collection}>{tr('campusCollection')}</Text>
          {onShare && (
            <IconButton onPress={onShare} label="Share this place" size={42}>
              <Share2 size={18} color={t.colors.text} />
            </IconButton>
          )}
          {place && <SavePlaceButton place={place} />}
        </View>
      </SafeAreaView>
      <View
        style={styles.frame}
        onLayout={(event) => setPhotoWidth(event.nativeEvent.layout.width)}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ translateY }, { scale }] }]}
        >
          {photos.length > 0 ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(event: NativeSyntheticEvent<NativeScrollEvent>) =>
                setPage(Math.round(event.nativeEvent.contentOffset.x / photoWidth))
              }
            >
              {photos.map((url) => (
                <View key={url} style={{ width: photoWidth, height: HERO_HEIGHT }}>
                  <CoverImage
                    uri={url}
                    recyclingKey={url}
                    style={{ width: photoWidth, height: HERO_HEIGHT }}
                  />
                </View>
              ))}
            </ScrollView>
          ) : (
            <GradientView colors={t.categoryGradient(category)} style={styles.fallback}>
              <CategoryIcon
                category={category}
                size={84}
                color="rgba(255,255,255,0.9)"
                strokeWidth={1.6}
              />
            </GradientView>
          )}
        </Animated.View>

        {/* The scrim keeps the white card's join and the page dots readable over
          any photograph — a bright sky otherwise makes the seam look broken. */}
        <GradientView
          colors={t.colors.photoScrimSoft}
          direction="vertical"
          style={styles.scrim}
        />

        {photos.length > 1 && (
          <View style={styles.dots} pointerEvents="none">
            {photos.map((url, index) => (
              <View key={url} style={[styles.dot, index === page && styles.dotActive]} />
            ))}
          </View>
        )}

        <Text style={styles.caption}>{tr('campusUniversity')}</Text>
      </View>
    </>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    frame: {
      height: HERO_HEIGHT,
      marginHorizontal: 12,
      borderRadius: 23,
      overflow: 'hidden',
      backgroundColor: t.colors.sunken,
    },
    toprow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 22,
      paddingBottom: 15,
    },
    collection: { ...text.overline, flex: 1, textAlign: 'center', color: t.colors.accent },
    caption: {
      ...text.overline,
      position: 'absolute',
      bottom: 15,
      left: 16,
      right: 16,
      color: t.colors.onPhoto,
    },
    fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    scrim: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 130,
      pointerEvents: 'none',
    },
    dots: {
      position: 'absolute',
      bottom: spacing.xl + spacing.md,
      left: 0,
      right: 0,
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 6,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: 'rgba(255,255,255,0.45)',
    },
    dotActive: { backgroundColor: t.colors.white, width: 18, borderRadius: radius.pill },
    chrome: {
      position: 'absolute',
      top: 0,
      left: spacing.lg,
      right: spacing.lg,
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
  })
