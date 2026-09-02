import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Circle, Footprints, Save, Square, TriangleAlert, Trash2 } from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { submitRecording } from '@/lib/campus-paths'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import type { PathPoints } from '@/types/database'
import { Button } from '@/components/ui/Button'

/**
 * Discard fixes worse than this while recording.
 *
 * A 40 m fix under tree canopy would put a kerb through a building. Since the
 * whole reason to walk a path rather than trace it from satellite is that the
 * trees hide it, filtering hard here matters more than usual.
 */
const MAX_ACCURACY_METRES = 25

/** Ignore movements smaller than this — GPS jitter, not walking. */
const MIN_STEP_METRES = 3

export default function RecordPathScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const cameraRef = useRef<Mapbox.Camera>(null)

  const [recording, setRecording] = useState(false)
  const [points, setPoints] = useState<PathPoints>([])
  const [label, setLabel] = useState('')
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [skipped, setSkipped] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const subscriptionRef = useRef<Location.LocationSubscription | null>(null)
  const pointsRef = useRef<PathPoints>([])
  pointsRef.current = points

  const stop = useCallback(() => {
    subscriptionRef.current?.remove()
    subscriptionRef.current = null
    setRecording(false)
  }, [])

  // Never leave the GPS running after the screen closes.
  useEffect(() => () => subscriptionRef.current?.remove(), [])

  async function start() {
    let granted: Location.LocationPermissionResponse
    try {
      granted = await Location.requestForegroundPermissionsAsync()
    } catch {
      setError('Location permission could not be requested.')
      return
    }

    if (granted.status !== 'granted') {
      setError('Location permission is needed to record a path.')
      return
    }

    setError(null)
    setRecording(true)

    try {
      subscriptionRef.current = await startWatching()
    } catch {
      // Without this the screen sits showing "recording" with no subscription
      // behind it, quietly collecting nothing.
      setRecording(false)
      setError('Could not start recording. Check that Location is on.')
    }
  }

  function startWatching() {
    return Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        distanceInterval: 2,
        timeInterval: 1000,
      },
      (position) => {
        const { latitude, longitude, accuracy: fixAccuracy } = position.coords
        setAccuracy(fixAccuracy)

        if (fixAccuracy !== null && fixAccuracy > MAX_ACCURACY_METRES) {
          setSkipped((count) => count + 1)
          return
        }

        const previous = pointsRef.current.at(-1)
        if (
          previous &&
          distanceMetres(
            { latitude, longitude },
            { latitude: previous[1], longitude: previous[0] },
          ) < MIN_STEP_METRES
        ) {
          return
        }

        setPoints((current) => [...current, [longitude, latitude]])
        cameraRef.current?.setCamera({
          centerCoordinate: [longitude, latitude],
          zoomLevel: 18,
          animationDuration: 400,
        })
      },
    )
  }

  const walked = points.reduce((total, point, index) => {
    if (index === 0) return 0
    const previous = points[index - 1]
    return (
      total +
      distanceMetres(
        { latitude: point[1], longitude: point[0] },
        { latitude: previous[1], longitude: previous[0] },
      )
    )
  }, 0)

  async function save() {
    if (points.length < 2) return
    setSaving(true)
    try {
      await submitRecording(points, label, walked)
      router.back()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send the recording.')
    } finally {
      setSaving(false)
    }
  }

  const trace = {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'LineString' as const, coordinates: points },
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Record a path' }} />

      <View style={styles.screen}>
        <Mapbox.MapView
          style={StyleSheet.absoluteFill}
          styleURL={Mapbox.StyleURL.SatelliteStreet}
          scaleBarEnabled={false}
          logoEnabled
          attributionEnabled
        >
          <Mapbox.Camera ref={cameraRef} followUserLocation={!recording} followZoomLevel={18} />
          <Mapbox.UserLocation visible androidRenderMode="normal" />

          {points.length > 1 && (
            <Mapbox.ShapeSource id="trace" shape={trace}>
              <Mapbox.LineLayer
                id="trace-line"
                style={{
                  lineColor: t.colors.accent,
                  lineWidth: 5,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            </Mapbox.ShapeSource>
          )}
        </Mapbox.MapView>

        <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
          <View style={styles.sheet}>
            <View style={styles.stats}>
              <View>
                <Text style={styles.distance}>{formatDistance(walked)}</Text>
                <Text style={styles.muted}>
                  {points.length} point{points.length === 1 ? '' : 's'} recorded
                </Text>
              </View>
              <View style={styles.badge}>
                <Footprints size={20} color={t.colors.accent} />
              </View>
            </View>

            {accuracy !== null && (
              <Text
                style={[
                  styles.accuracy,
                  accuracy > MAX_ACCURACY_METRES && styles.accuracyBad,
                ]}
              >
                GPS accurate to {Math.round(accuracy)} m
                {accuracy > MAX_ACCURACY_METRES
                  ? ` — too poor to record, ${skipped} fixes skipped. Step into the open.`
                  : ''}
              </Text>
            )}

            {error && (
              <View style={styles.error}>
                <TriangleAlert size={15} color={t.colors.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {!recording && points.length > 1 && (
              <TextInput
                value={label}
                onChangeText={setLabel}
                placeholder="Name this path, e.g. Main gate to Panini Hostel"
                placeholderTextColor={t.colors.textMuted}
                style={styles.input}
              />
            )}

            <View style={styles.actions}>
              {recording ? (
                <Button
                  label="Stop"
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<Square size={16} color={t.colors.onBrand} fill={t.colors.onBrand} />}
                  onPress={stop}
                  style={styles.grow}
                />
              ) : (
                <>
                  <Button
                    label={points.length > 0 ? 'Resume' : 'Start walking'}
                    variant="accent"
                    size="lg"
                    icon={<Circle size={16} color={t.colors.onBrand} fill={t.colors.onBrand} />}
                    onPress={start}
                    style={styles.grow}
                  />
                  {points.length > 1 && (
                    <Button
                      label="Send"
                      variant="primary"
                      size="lg"
                      loading={saving}
                      icon={<Save size={16} color={t.colors.onBrand} />}
                      onPress={save}
                      style={styles.grow}
                    />
                  )}
                </>
              )}

              {!recording && points.length > 0 && (
                <Button
                  label=""
                  variant="secondary"
                  size="lg"
                  icon={<Trash2 size={16} color={t.colors.danger} />}
                  onPress={() => {
                    setPoints([])
                    setSkipped(0)
                  }}
                />
              )}
            </View>

            <Text style={styles.hint}>
              Walk the path at a steady pace. The trace is sent to the dashboard for review — an
              admin publishes it before anyone is routed along it.
            </Text>
          </View>
        </SafeAreaView>
      </View>
    </>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: spacing.lg,
    ...t.shadow.lift,
  },
  stats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  distance: { fontFamily: fonts.heading, fontSize: 28, color: t.colors.text },
  muted: { fontFamily: fonts.body, fontSize: 13, color: t.colors.textMuted, marginTop: 2 },
  badge: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accuracy: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: t.colors.textMuted,
    marginTop: spacing.sm,
  },
  accuracyBad: { color: t.colors.danger },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  errorText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: t.colors.danger },
  input: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: t.colors.text,
    backgroundColor: t.colors.bg,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 46,
    marginTop: spacing.md,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  grow: { flex: 1 },
  hint: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 16,
    color: t.colors.textMuted,
    marginTop: spacing.md,
  },
})
