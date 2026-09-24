import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import * as Location from 'expo-location'
import { Headphones, Vibrate } from 'lucide-react-native'
import { SoundBeacon, beaconAvailable } from '@/lib/audio-beacon'
import { pulseInterval, relativeBearing, walkingDirection } from '@/lib/guidance'
import type { LatLng } from '@/lib/geo'
import type { Position } from '@/lib/route-progress'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'

/**
 * The two ways to find the direction without looking at the map.
 *
 *   Find the way   the phone pulses, slowly while pointed away from the way
 *                  to walk and faster as it comes round, then gives one
 *                  distinct buzz when pointing along it.
 *   Sound beacon   in headphones, a tick from the direction of the way, and a
 *                  chime when facing it. Offered only on builds that can
 *                  play it.
 *
 * "The way" is a point a few metres further along the route, not the next
 * turn — pointing at a turn round a corner would send someone across a lawn.
 * Both use the compass, so both ask the visitor to hold the phone flat and
 * in front of them.
 */
export function GuidanceControls({ here, line }: { here: LatLng | null; line: Position[] }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const [vibrating, setVibrating] = useState(false)
  const [beaconOn, setBeaconOn] = useState(false)
  const [canBeacon] = useState(beaconAvailable)

  const hereRef = useRef(here)
  hereRef.current = here
  const lineRef = useRef(line)
  lineRef.current = line
  const relativeRef = useRef<number | null>(null)

  // The compass, while either is on.
  useEffect(() => {
    if (!vibrating && !beaconOn) return
    let subscription: Location.LocationSubscription | null = null
    let cancelled = false
    Location.watchHeadingAsync((value) => {
      const heading = value.trueHeading >= 0 ? value.trueHeading : value.magHeading
      const position = hereRef.current
      const way = position ? walkingDirection(position, lineRef.current) : null
      relativeRef.current =
        way !== null && Number.isFinite(heading) ? relativeBearing(way, heading) : null
    })
      .then((watch) => {
        if (cancelled) watch.remove()
        else subscription = watch
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      subscription?.remove()
      relativeRef.current = null
    }
  }, [vibrating, beaconOn])

  // The vibration compass: a pulse, then the next one scheduled from the
  // current error — so the rhythm follows the phone as it turns.
  useEffect(() => {
    if (!vibrating) return
    let timer: ReturnType<typeof setTimeout> | null = null
    let onCourse = false
    let alive = true
    const beat = () => {
      if (!alive) return
      const relative = relativeRef.current
      if (relative === null) {
        timer = setTimeout(beat, 500)
        return
      }
      const interval = pulseInterval(relative)
      if (interval === null) {
        if (!onCourse) {
          onCourse = true
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
          AccessibilityInfo.announceForAccessibility(tr('guidanceThisWay'))
        }
        timer = setTimeout(beat, 300)
        return
      }
      onCourse = false
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
      timer = setTimeout(beat, interval)
    }
    beat()
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
  }, [vibrating, tr])

  // The sound beacon.
  useEffect(() => {
    if (!beaconOn) return
    const beacon = new SoundBeacon()
    let alive = true
    let timer: ReturnType<typeof setInterval> | null = null
    beacon
      .start()
      .then((started) => {
        if (!alive) {
          beacon.stop()
          return
        }
        if (!started) {
          setBeaconOn(false)
          return
        }
        timer = setInterval(() => beacon.update(relativeRef.current), 120)
      })
      .catch(() => setBeaconOn(false))
    return () => {
      alive = false
      if (timer) clearInterval(timer)
      beacon.stop()
    }
  }, [beaconOn])

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => setVibrating((on) => !on)}
        style={[styles.pill, vibrating && styles.pillOn]}
        accessibilityRole="switch"
        accessibilityState={{ checked: vibrating }}
        accessibilityLabel={tr('guidanceFind')}
        accessibilityHint={tr('guidanceFindHint')}
      >
        <Vibrate size={16} color={vibrating ? t.colors.onBrand : t.colors.text} />
        <Text style={[styles.label, vibrating && styles.labelOn]}>{tr('guidanceFind')}</Text>
      </Pressable>
      {canBeacon && (
        <Pressable
          onPress={() => setBeaconOn((on) => !on)}
          style={[styles.pill, beaconOn && styles.pillOn]}
          accessibilityRole="switch"
          accessibilityState={{ checked: beaconOn }}
          accessibilityLabel={tr('guidanceBeacon')}
          accessibilityHint={tr('guidanceBeaconHint')}
        >
          <Headphones size={16} color={beaconOn ? t.colors.onBrand : t.colors.text} />
          <Text style={[styles.label, beaconOn && styles.labelOn]}>{tr('guidanceBeacon')}</Text>
        </Pressable>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: t.colors.border,
      backgroundColor: t.colors.surface,
      paddingHorizontal: spacing.md,
      minHeight: 44,
    },
    pillOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
    label: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: t.colors.text },
    labelOn: { fontFamily: fonts.bodySemi, color: t.colors.onBrand },
  })
