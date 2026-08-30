import { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'

/**
 * Five bars that rise and fall while narration plays.
 *
 * expo-speech exposes no amplitude, so this is choreography rather than a
 * meter — each bar loops on its own period so the set never falls into step.
 * What it earns is the difference between a screen that says audio is playing
 * and one that visibly is.
 */
const PERIODS = [520, 380, 640, 440, 560]

export function SpeakingWave({
  playing,
  color,
  height = 16,
}: {
  playing: boolean
  color: string
  height?: number
}) {
  return (
    <View style={[styles.row, { height }]}>
      {PERIODS.map((period, index) => (
        <Bar key={index} playing={playing} color={color} height={height} period={period} />
      ))}
    </View>
  )
}

function Bar({
  playing,
  color,
  height,
  period,
}: {
  playing: boolean
  color: string
  height: number
  period: number
}) {
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (!playing) {
      progress.stopAnimation()
      Animated.timing(progress, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start()
      return
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: period,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0.15,
          duration: period,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [playing, period, progress])

  return (
    <Animated.View
      style={[
        styles.bar,
        {
          height,
          backgroundColor: color,
          transform: [
            // Scale rather than height so it stays on the native thread.
            { scaleY: progress.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) },
          ],
        },
      ]}
    />
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bar: { width: 3, borderRadius: 2 },
})
