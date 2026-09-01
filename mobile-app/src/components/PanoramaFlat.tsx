import { useEffect, useRef, useState } from 'react'
import { Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { MoveHorizontal, View as View360 } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'

const VIEWPORT_HEIGHT = 220

/**
 * Fallback panorama: the equirectangular image shown flat and scrolled
 * sideways, with no reprojection.
 *
 * Used only when expo-gl is unavailable — that is, on a development build made
 * before the GL viewer was added. Straight lines near the poles bow here,
 * because this is the raw source image rather than a rendered view of it.
 *
 * Equirectangular images are 2:1 by definition, so the scroll width follows
 * from the height rather than being measured.
 */
export function PanoramaFlat({ url }: { url: string }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const scrollRef = useRef<ScrollView>(null)
  const [viewportWidth, setViewportWidth] = useState(Dimensions.get('window').width)

  const imageWidth = VIEWPORT_HEIGHT * 2

  // Start in the middle so there is somewhere to pan in both directions —
  // opening hard against the left edge reads as a broken image.
  useEffect(() => {
    const offset = Math.max(0, (imageWidth - viewportWidth) / 2)
    const timer = setTimeout(
      () => scrollRef.current?.scrollTo({ x: offset, animated: false }),
      50,
    )
    return () => clearTimeout(timer)
  }, [imageWidth, viewportWidth])

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <View360 size={16} color={t.colors.success} />
        <Text style={styles.title}>360° view</Text>
      </View>

      <View
        style={styles.frame}
        onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          // Free scrolling rather than paging: this is a continuous view, so
          // snapping would fight the gesture.
          decelerationRate="normal"
        >
          <Image
            source={{ uri: url }}
            style={{ width: imageWidth, height: VIEWPORT_HEIGHT }}
            contentFit="cover"
            transition={200}
          />
        </ScrollView>

        <View style={styles.hint} pointerEvents="none">
          <MoveHorizontal size={13} color={t.colors.onBrand} />
          <Text style={styles.hintText}>{tr('dragToLookAround')}</Text>
        </View>
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  wrapper: {
    marginTop: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: t.colors.text,
  },
  frame: {
    height: VIEWPORT_HEIGHT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: t.colors.border,
  },
  hint: {
    position: 'absolute',
    bottom: spacing.md,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  hintText: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: t.colors.onBrand,
  },
})
