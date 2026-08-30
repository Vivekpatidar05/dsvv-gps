import { useState } from 'react'
import {
  Animated,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowLeft, Share2 } from 'lucide-react-native'
import { glyphFor, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { IconButton } from '@/components/ui/Button'
import { GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'

const { width: SCREEN_WIDTH } = Dimensions.get('window')

export const HERO_HEIGHT = 330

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
 */
export function ParallaxHero({
  photos,
  category,
  scrollY,
  onShare,
}: {
  photos: string[]
  category: string | null
  /** The owning screen's scroll position, for the parallax. */
  scrollY: Animated.Value
  onShare?: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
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
    <View style={styles.frame}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY }, { scale }] }]}>
        {photos.length > 0 ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event: NativeSyntheticEvent<NativeScrollEvent>) =>
              setPage(Math.round(event.nativeEvent.contentOffset.x / SCREEN_WIDTH))
            }
          >
            {photos.map((url) => (
              <View key={url} style={styles.slide}>
                <CoverImage uri={url} recyclingKey={url} />
              </View>
            ))}
          </ScrollView>
        ) : (
          <GradientView colors={t.categoryGradient(category)} style={styles.fallback}>
            <Text style={styles.glyph}>{glyphFor(category)}</Text>
          </GradientView>
        )}
      </Animated.View>

      {/* The scrim keeps the white card's join and the page dots readable over
          any photograph — a bright sky otherwise makes the seam look broken. */}
      <GradientView
        colors={['rgba(23,20,50,0)', 'rgba(23,20,50,0.55)']}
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

      <SafeAreaView style={styles.chrome} edges={['top']} pointerEvents="box-none">
        <IconButton onPress={() => router.back()} tone="blur" label="Go back">
          <ArrowLeft size={20} color={t.colors.text} />
        </IconButton>
        {onShare && (
          <IconButton onPress={onShare} tone="blur" label="Share this place">
            <Share2 size={18} color={t.colors.text} />
          </IconButton>
        )}
      </SafeAreaView>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  frame: { height: HERO_HEIGHT, overflow: 'hidden', backgroundColor: t.colors.sunken },
  slide: { width: SCREEN_WIDTH, height: HERO_HEIGHT },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 84 },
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
