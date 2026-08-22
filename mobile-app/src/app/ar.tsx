import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams } from 'expo-router'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Location from 'expo-location'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Compass, MapPin, Navigation2, TriangleAlert } from 'lucide-react-native'
import {
  bearingDegrees,
  compassPoint,
  distanceMetres,
  formatDistance,
  formatWalkingTime,
  shortestRotation,
} from '@/lib/geo'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

/** Close enough that pointing an arrow stops being useful. */
const ARRIVED_METRES = 20

export default function ArGuideScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const params = useLocalSearchParams<{ lat: string; lng: string; name: string }>()
  const [cameraPermission, requestCameraPermission] = useCameraPermissions()

  const [position, setPosition] = useState<Location.LocationObject | null>(null)
  const [heading, setHeading] = useState<number | null>(null)
  const [locationDenied, setLocationDenied] = useState(false)

  const target = useMemo(
    () => ({ latitude: Number(params.lat), longitude: Number(params.lng) }),
    [params.lat, params.lng],
  )

  useEffect(() => {
    let positionSub: Location.LocationSubscription | null = null
    let headingSub: Location.LocationSubscription | null = null

    async function start() {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        setLocationDenied(true)
        return
      }

      positionSub = await Location.watchPositionAsync(
        // Balanced rather than highest: metre-level precision is pointless when
        // the arrow only needs to distinguish directions, and the high-accuracy
        // mode drains the battery of someone walking a 93-acre campus.
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 2 },
        setPosition,
      )

      headingSub = await Location.watchHeadingAsync((value) => {
        // trueHeading is -1 until the magnetometer has calibrated; magHeading
        // is close enough for a campus and available immediately.
        setHeading(value.trueHeading >= 0 ? value.trueHeading : value.magHeading)
      })
    }

    void start()
    return () => {
      positionSub?.remove()
      headingSub?.remove()
    }
  }, [])

  const distance = position ? distanceMetres(position.coords, target) : null
  const bearing = position ? bearingDegrees(position.coords, target) : null
  const arrived = distance !== null && distance <= ARRIVED_METRES

  // Where the arrow should point on screen: the target's compass bearing minus
  // whichever way the phone is currently facing.
  const desired = bearing !== null && heading !== null ? (bearing - heading + 360) % 360 : null

  const rotation = useRef(new Animated.Value(0)).current
  const cumulative = useRef(0)

  useEffect(() => {
    if (desired === null) return

    // Accumulate rotation along the shortest path so the arrow never sweeps
    // the long way round when the heading crosses north.
    const normalised = ((cumulative.current % 360) + 360) % 360
    cumulative.current += shortestRotation(normalised, desired)

    Animated.timing(rotation, {
      toValue: cumulative.current,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start()
  }, [desired, rotation])

  const spin = rotation.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg'],
  })

  if (!cameraPermission?.granted) {
    return (
      <>
        <Stack.Screen options={{ title: 'Guide me' }} />
        <View style={styles.gate}>
          <View style={styles.gateIcon}>
            <Compass size={26} color={t.colors.accent} />
          </View>
          <Text style={styles.gateTitle}>Camera access needed</Text>
          <Text style={styles.gateBody}>
            The guide points an arrow over the camera view towards {params.name}.
          </Text>
          <Pressable style={styles.gateButton} onPress={() => requestCameraPermission()}>
            <Text style={styles.gateButtonText}>Allow camera</Text>
          </Pressable>
        </View>
      </>
    )
  }

  return (
    <>
      <Stack.Screen options={{ title: params.name ?? 'Guide me' }} />

      <View style={styles.screen}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" />

        <View style={styles.centre} pointerEvents="none">
          {arrived ? (
            <View style={styles.arrived}>
              <MapPin size={44} color={t.colors.onBrand} />
            </View>
          ) : desired !== null ? (
            <Animated.View style={[styles.arrow, { transform: [{ rotate: spin }] }]}>
              <Navigation2 size={72} color={t.colors.onBrand} fill={t.colors.accent} />
            </Animated.View>
          ) : null}
        </View>

        <SafeAreaView style={styles.bottom} edges={['bottom']} pointerEvents="box-none">
          {locationDenied ? (
            <Panel tone="error">
              <TriangleAlert size={16} color={t.colors.onBrand} />
              <Text style={styles.panelText}>
                Location is off, so the arrow cannot point anywhere. Turn it on in Android
                settings and reopen this screen.
              </Text>
            </Panel>
          ) : position === null || heading === null ? (
            <Panel>
              <Compass size={16} color={t.colors.onBrand} />
              <Text style={styles.panelText}>
                Finding your position — step outside if you are indoors, and move the phone in a
                figure of eight to settle the compass.
              </Text>
            </Panel>
          ) : arrived ? (
            <Panel tone="success">
              <MapPin size={16} color={t.colors.onBrand} />
              <Text style={styles.panelText}>
                You have arrived at {params.name}.
              </Text>
            </Panel>
          ) : (
            <View style={styles.readout}>
              <Text style={styles.distance}>{formatDistance(distance ?? 0)}</Text>
              <Text style={styles.subline}>
                {formatWalkingTime(distance ?? 0)} · head {compassPoint(bearing ?? 0)}
              </Text>
              {position.coords.accuracy !== null && position.coords.accuracy > 25 && (
                <Text style={styles.accuracy}>
                  Position accurate to about {Math.round(position.coords.accuracy)} m — the arrow
                  may wander under trees or between buildings.
                </Text>
              )}
            </View>
          )}
        </SafeAreaView>
      </View>
    </>
  )
}

function Panel({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode
  tone?: 'neutral' | 'error' | 'success'
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const background =
    tone === 'error' ? t.colors.danger : tone === 'success' ? t.colors.success : 'rgba(0,0,0,0.65)'

  return <View style={[styles.panel, { backgroundColor: background }]}>{children}</View>
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  centre: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  arrived: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: t.colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
    gap: spacing.md,
  },
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  panelText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: t.colors.onBrand,
  },
  readout: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  distance: {
    fontFamily: fonts.heading,
    fontSize: 34,
    color: t.colors.onBrand,
  },
  subline: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },
  accuracy: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.6)',
    marginTop: spacing.sm,
  },
  gate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: t.colors.bg,
  },
  gateIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateTitle: {
    fontFamily: fonts.heading,
    fontSize: 19,
    color: t.colors.text,
    marginTop: spacing.lg,
  },
  gateBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  gateButton: {
    backgroundColor: t.colors.brandDeep,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    marginTop: spacing.xl,
  },
  gateButtonText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: t.colors.onBrand },
})
