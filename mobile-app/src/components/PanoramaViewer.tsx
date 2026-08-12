import { useEffect, useRef, useState } from 'react'
import { Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { MoveHorizontal, View as View360 } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/lib/theme'

const VIEWPORT_HEIGHT = 220

/**
 * A 360° panorama, panned by dragging.
 *
 * Honest about what it is: the image is equirectangular, and this shows it
 * flat and lets you scroll across it, rather than reprojecting it onto a
 * sphere. Straight lines near the top and bottom will look bowed, exactly as
 * they do in the source file.
 *
 * The alternative — real spherical projection with gyroscope control — needs a
 * native renderer (three.js on expo-gl, or a WebView), which means another
 * native build. This version costs no dependency and works today, which is the
 * right trade until the tour is proven worth the extra weight.
 *
 * Equirectangular images are 2:1 by definition, so the scroll width is derived
 * from that rather than measured.
 */
export function PanoramaViewer({ url }: { url: string }) {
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
        <View360 size={16} color={colors.teal} />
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
          <MoveHorizontal size={13} color={colors.white} />
          <Text style={styles.hintText}>Drag to look around</Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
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
    color: colors.ink,
  },
  frame: {
    height: VIEWPORT_HEIGHT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.line,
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
    color: colors.white,
  },
})
