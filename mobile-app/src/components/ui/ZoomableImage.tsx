import { useEffect } from 'react'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Image } from 'expo-image'

const MAX_SCALE = 4
const DOUBLE_TAP_SCALE = 2.4

/**
 * A photograph that pinches, pans and double-taps like every phone gallery.
 *
 * Runs on Reanimated's UI thread, so the picture tracks the fingers at frame
 * rate rather than at JavaScript speed. `onZoomChange` tells the pager to stop
 * capturing horizontal drags while zoomed in — otherwise panning across a
 * zoomed photo turns the page instead.
 *
 * The pan gesture is enabled from outside (`panEnabled`) rather than checked
 * inside, because an enabled pan claims the touch before the pager ever sees
 * it — the decision has to be made before the gesture begins, not during it.
 */
export function ZoomableImage({
  uri,
  width,
  height,
  active,
  panEnabled,
  onZoomChange,
}: {
  uri: string
  width: number
  height: number
  /** False once the pager has moved on — resets the zoom quietly. */
  active: boolean
  panEnabled: boolean
  onZoomChange: (zoomed: boolean) => void
}) {
  const scale = useSharedValue(1)
  const savedScale = useSharedValue(1)
  const offsetX = useSharedValue(0)
  const offsetY = useSharedValue(0)
  const savedX = useSharedValue(0)
  const savedY = useSharedValue(0)

  useEffect(() => {
    if (active) return
    scale.value = 1
    savedScale.value = 1
    offsetX.value = 0
    offsetY.value = 0
    savedX.value = 0
    savedY.value = 0
  }, [active, scale, savedScale, offsetX, offsetY, savedX, savedY])

  const settle = (zoomed: boolean) => {
    'worklet'
    if (!zoomed) {
      scale.value = withTiming(1, { duration: 180 })
      savedScale.value = 1
      offsetX.value = withTiming(0, { duration: 180 })
      offsetY.value = withTiming(0, { duration: 180 })
      savedX.value = 0
      savedY.value = 0
    }
    runOnJS(onZoomChange)(zoomed)
  }

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      'worklet'
      scale.value = Math.min(MAX_SCALE, Math.max(0.85, savedScale.value * event.scale))
    })
    .onEnd(() => {
      'worklet'
      if (scale.value <= 1.02) {
        settle(false)
        return
      }
      savedScale.value = scale.value
      settle(true)
    })

  const pan = Gesture.Pan()
    .enabled(panEnabled)
    .onUpdate((event) => {
      'worklet'
      // The photo may leave the frame only as far as its own magnified edge.
      const boundX = (width * (scale.value - 1)) / 2
      const boundY = (height * (scale.value - 1)) / 2
      offsetX.value = Math.min(boundX, Math.max(-boundX, savedX.value + event.translationX))
      offsetY.value = Math.min(boundY, Math.max(-boundY, savedY.value + event.translationY))
    })
    .onEnd(() => {
      'worklet'
      savedX.value = offsetX.value
      savedY.value = offsetY.value
    })

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      'worklet'
      if (scale.value > 1.02) {
        settle(false)
      } else {
        scale.value = withTiming(DOUBLE_TAP_SCALE, { duration: 200 })
        savedScale.value = DOUBLE_TAP_SCALE
        runOnJS(onZoomChange)(true)
      }
    })

  const composed = Gesture.Race(doubleTap, Gesture.Simultaneous(pinch, pan))

  const transform = useAnimatedStyle(() => ({
    transform: [
      { translateX: offsetX.value },
      { translateY: offsetY.value },
      { scale: scale.value },
    ],
  }))

  return (
    <GestureDetector gesture={composed}>
      <Animated.View style={[{ width, height }, transform]}>
        <Image source={{ uri }} style={{ width, height }} contentFit="contain" />
      </Animated.View>
    </GestureDetector>
  )
}
