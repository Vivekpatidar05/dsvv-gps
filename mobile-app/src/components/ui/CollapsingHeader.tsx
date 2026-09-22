import { cloneElement, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react'
import {
  Animated,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type RefreshControlProps,
  type ScrollViewProps,
} from 'react-native'
import { useThemedStyles } from '@/lib/ThemeContext'
import type { Theme } from '@/lib/theme'

/** Close to the real height, for the one frame before the header is measured. */
const ESTIMATED_HEIGHT = 68

/**
 * A scrolling page whose header steps aside while the page is being read.
 *
 * Scrolling down slides the header up and out of the way, so the photographs
 * and the list have the whole screen. Scrolling up by any amount brings it
 * straight back, however far down the page is — the language switch and the
 * sign scanner live in that header, and they should be a flick away, not a
 * scroll all the way to the top.
 *
 * The header's travel is tied to the scroll position itself (a clamped
 * difference, not a timer or a threshold), so it moves exactly as far as the
 * finger does and runs on the native thread: nothing for JavaScript to fall
 * behind on during a fast fling.
 *
 * Everything below the header scrolls normally. Put a screen's own title,
 * search field or hero inside `children`, not in `header`, and it leaves with
 * the rest of the page.
 */
export function CollapsingHeaderScrollView({
  header,
  refreshControl,
  contentContainerStyle,
  children,
  ...rest
}: Omit<ScrollViewProps, 'onScroll' | 'refreshControl'> & {
  header: ReactNode
  refreshControl?: ReactElement<RefreshControlProps>
}) {
  const styles = useThemedStyles(makeStyles)
  const scrollY = useRef(new Animated.Value(0)).current
  const [height, setHeight] = useState(ESTIMATED_HEIGHT)

  const { translateY, edge } = useMemo(() => {
    // Pull-to-refresh and overscroll report negative offsets. Fed to the
    // clamp, they would bank "extra shown" that the next scroll down has to
    // pay off before the header starts to move.
    const offset = scrollY.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 1],
      extrapolateLeft: 'clamp',
    })
    const hidden = Animated.diffClamp(offset, 0, height)
    return {
      translateY: hidden.interpolate({
        inputRange: [0, height],
        outputRange: [0, -height],
        extrapolate: 'clamp',
      }),
      // A hairline under the header once anything has scrolled beneath it.
      // At the top of the page there is nothing to separate it from.
      edge: offset.interpolate({ inputRange: [0, 16], outputRange: [0, 1], extrapolate: 'clamp' }),
    }
  }, [scrollY, height])

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY],
  )

  const onHeaderLayout = (event: LayoutChangeEvent) => {
    const measured = Math.round(event.nativeEvent.layout.height)
    if (measured > 0) setHeight((current) => (current === measured ? current : measured))
  }

  return (
    <View style={styles.frame}>
      <Animated.ScrollView
        {...rest}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[contentContainerStyle, { paddingTop: height }]}
        // The spinner would otherwise appear behind the header.
        refreshControl={
          refreshControl && cloneElement(refreshControl, { progressViewOffset: height })
        }
      >
        {children}
      </Animated.ScrollView>
      <Animated.View
        style={[styles.header, { transform: [{ translateY }] }]}
        onLayout={onHeaderLayout}
      >
        {header}
        <Animated.View style={[styles.edge, { opacity: edge }]} pointerEvents="none" />
      </Animated.View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    // Clips the header as it slides up, so it disappears at the top edge of
    // the page instead of being drawn over the status bar.
    frame: { flex: 1, overflow: 'hidden' },
    header: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      // Opaque: the page scrolls underneath it.
      backgroundColor: t.colors.bg,
    },
    edge: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: t.colors.border,
    },
  })
