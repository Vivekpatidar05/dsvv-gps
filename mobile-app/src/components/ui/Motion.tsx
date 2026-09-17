import { useEffect, useRef, type ReactNode } from 'react'
import { Animated, Easing, Pressable, type ViewStyle } from 'react-native'

/**
 * Motion primitives, built on React Native's own Animated API.
 *
 * Reanimated is installed and would be the usual choice, but it honours the
 * system "reduce motion" setting — which is switched on for a meaningful share
 * of devices, and on at least one of the phones this app is demonstrated from.
 * Animation that silently does nothing on the reviewer's handset is worse than
 * none, so these use the built-in API, which always runs.
 *
 * Everything drives opacity and transform only, so it runs on the native
 * thread and never touches the JavaScript thread while scrolling.
 */

/** Longest stagger delay, so a long list does not animate for several seconds. */
const MAX_STAGGER_MS = 320

export function FadeInUp({
  children,
  index = 0,
  distance = 14,
  duration = 320,
  style,
}: {
  children: ReactNode
  /** Position in a list — later items start slightly later. */
  index?: number
  distance?: number
  duration?: number
  style?: ViewStyle | ViewStyle[]
}) {
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const delay = Math.min(index * 45, MAX_STAGGER_MS)
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [progress, index, duration])

  return (
    <Animated.View
      style={[
        style ?? {},
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [distance, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

/**
 * A card that presses in under the finger.
 *
 * Scale alone reads as flat; dropping the opacity very slightly at the same
 * time is what makes it feel like the surface moved away rather than shrank.
 */
const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export function PressCard({
  children,
  onPress,
  style,
  scaleTo = 0.97,
}: {
  children: ReactNode
  onPress: () => void
  style?: ViewStyle | ViewStyle[]
  scaleTo?: number
}) {
  const scale = useRef(new Animated.Value(1)).current

  const animate = (toValue: number) =>
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 40,
      bounciness: 6,
    }).start()

  /*
    One view, not two.
    This used to put the caller's style on the Pressable and then wrap the
    children in a plain Animated.View. The wrapper had no flexDirection, so a
    card asking for a row laid its children out in a column regardless: the
    thumbnail sat above the name instead of beside it, in every list built on a
    PressCard. Animating the Pressable itself removes the wrapper, so the style
    lands on the same box the children are laid out in — and properties like
    flex, which position the card inside its own parent, keep working.
  */
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => animate(scaleTo)}
      onPressOut={() => animate(1)}
      style={[style ?? {}, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  )
}

/** A slow breathing pulse — used behind the selected map marker. */
export function Pulse({
  children,
  active = true,
  style,
}: {
  children: ReactNode
  active?: boolean
  style?: ViewStyle
}) {
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (!active) {
      progress.setValue(0)
      return
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [active, progress])

  return (
    <Animated.View
      style={[
        style ?? {},
        {
          opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
          transform: [
            {
              scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** Slides a panel up from the bottom edge — the map's place card. */
export function SlideUp({
  children,
  style,
}: {
  children: ReactNode
  style?: ViewStyle | ViewStyle[]
}) {
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const animation = Animated.spring(progress, {
      toValue: 1,
      useNativeDriver: true,
      speed: 14,
      bounciness: 5,
    })
    animation.start()
    return () => animation.stop()
  }, [progress])

  return (
    <Animated.View
      style={[
        style ?? {},
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [220, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}
