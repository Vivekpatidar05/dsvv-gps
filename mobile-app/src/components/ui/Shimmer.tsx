import { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native'
import { radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

/**
 * A shimmering placeholder block.
 *
 * Replaces the spinner. A spinner says "wait, something is happening
 * elsewhere"; a skeleton in the shape of the content says "this is arriving
 * here", and the layout does not jump when it does. It is the cheapest change
 * that makes an app feel considered while loading.
 */
export function Shimmer({ style }: { style?: ViewStyle | ViewStyle[] }) {
  const styles = useThemedStyles(makeStyles)
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1250,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [progress])

  return (
    <View style={[styles.base, style ?? {}]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.sheen,
          {
            opacity: progress.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [0.25, 0.75, 0.25],
            }),
          },
        ]}
      />
    </View>
  )
}

/** A placeholder shaped like one row of the buildings or tourist list. */
export function ListRowSkeleton() {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.row}>
      <Shimmer style={styles.thumb} />
      <View style={styles.rowBody}>
        <Shimmer style={styles.line} />
        <Shimmer style={[styles.line, styles.lineShort]} />
        <Shimmer style={[styles.line, styles.lineTiny]} />
      </View>
    </View>
  )
}

/** Several rows, for a list that has not loaded yet. */
export function ListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, index) => (
        <ListRowSkeleton key={index} />
      ))}
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  base: {
    backgroundColor: t.colors.border,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  sheen: { backgroundColor: '#FFFFFF' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...t.shadow.soft,
  },
  thumb: { width: 56, height: 56, borderRadius: 16 },
  rowBody: { flex: 1, gap: 7 },
  line: { height: 11, width: '78%', borderRadius: 6 },
  lineShort: { width: '58%', height: 9 },
  lineTiny: { width: '34%', height: 9 },
})
