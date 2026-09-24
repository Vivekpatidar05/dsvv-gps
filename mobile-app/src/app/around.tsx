import { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { Stack } from 'expo-router'
import * as Haptics from 'expo-haptics'
import * as Location from 'expo-location'
import * as Speech from 'expo-speech'
import { Compass, Volume2 } from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { useHelpPoints } from '@/hooks/useVisitData'
import { placesAround, pointedAt, type AroundItem, type AroundPlace } from '@/lib/guidance'
import { distanceMetres, formatDistance, type LatLng } from '@/lib/geo'
import { env } from '@/lib/env'
import { bcp47For } from '@/lib/nav-voice'
import { useI18n, useLocalised } from '@/lib/i18n'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

/** Beyond this from every mapped place, the visitor is not on campus. */
const RADIUS_METRES = 300
/** A heading with no update for this long is a compass that has stopped. */
const COMPASS_QUIET_MS = 4000

/**
 * What's around me.
 *
 * The visitor holds the phone flat and points it around them; whatever mapped
 * place it points at within 300 m is read out — its name, how far, and which
 * way as a clock hour — and a tap on the wrist marks each new one. Below, the
 * same places as a list, for a screen reader to step through.
 *
 * It is how a blind or partially sighted visitor builds a picture of an
 * unfamiliar campus, and it answers "what is that building?" for anyone.
 */
export default function AroundScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr, lang } = useI18n()
  const localised = useLocalised()
  const { places } = usePlaces()
  const { points: helpPoints } = useHelpPoints()

  const [here, setHere] = useState<LatLng | null>(null)
  const [heading, setHeading] = useState<number | null>(null)
  const [headingAt, setHeadingAt] = useState(0)
  const [denied, setDenied] = useState(false)
  const [speak, setSpeak] = useState(true)
  // The clock, read in effects rather than during render.
  const [now, setNow] = useState(0)

  useEffect(() => {
    setNow(Date.now())
    let position: Location.LocationSubscription | null = null
    let compass: Location.LocationSubscription | null = null
    let cancelled = false
    async function start() {
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync()
        if (cancelled) return
        if (!granted) {
          setDenied(true)
          return
        }
        position = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 5 },
          (fix) => setHere(fix.coords),
        )
        compass = await Location.watchHeadingAsync((value) => {
          const bearing = value.trueHeading >= 0 ? value.trueHeading : value.magHeading
          if (!Number.isFinite(bearing)) return
          setHeading(bearing)
          setHeadingAt(Date.now())
        })
        if (cancelled) {
          position.remove()
          compass.remove()
        }
      } catch {
        setDenied(true)
      }
    }
    void start()
    const timer = setInterval(() => setNow(Date.now()), 2000)
    return () => {
      cancelled = true
      position?.remove()
      compass?.remove()
      clearInterval(timer)
      Speech.stop().catch(() => undefined)
    }
  }, [])

  const candidates = useMemo<AroundPlace[]>(() => {
    const named: AroundPlace[] = places.map((place) => ({
      id: place.id,
      name: localised(place.name, place.nameHi) ?? place.name,
      latitude: place.latitude,
      longitude: place.longitude,
    }))
    for (const point of helpPoints) {
      if (point.latitude === null || point.longitude === null) continue
      named.push({
        id: point.id,
        name: localised(point.name, point.nameHi) ?? point.name,
        latitude: point.latitude,
        longitude: point.longitude,
      })
    }
    return named
  }, [places, helpPoints, localised])

  const items: AroundItem[] = useMemo(
    () => (here && heading !== null ? placesAround(here, heading, candidates, RADIUS_METRES) : []),
    [here, heading, candidates],
  )
  const pointed = heading !== null ? pointedAt(items, heading) : null
  const compassQuiet = heading === null || now - headingAt > COMPASS_QUIET_MS

  const describe = (item: AroundItem) =>
    tr('aroundAt', { name: item.name, distance: formatDistance(item.metres), hour: item.clock })

  // A new place in the beam: a tap on the wrist, and its name read out.
  const lastSpokenRef = useRef<string | null>(null)
  const describeRef = useRef(describe)
  describeRef.current = describe
  useEffect(() => {
    const id = pointed?.id ?? null
    if (id === lastSpokenRef.current) return
    lastSpokenRef.current = id
    if (!pointed) return
    Haptics.selectionAsync().catch(() => undefined)
    if (speak) {
      Speech.stop().catch(() => undefined)
      Speech.speak(describeRef.current(pointed), { language: bcp47For(lang), rate: 0.98 })
    }
  }, [pointed, speak, lang])

  const nearestAnywhere = useMemo(() => {
    if (!here || candidates.length === 0) return null
    return Math.min(...candidates.map((place) => distanceMetres(here, place)))
  }, [here, candidates])
  const campusCentre =
    env.campus.lat !== 0 ? { latitude: env.campus.lat, longitude: env.campus.lng } : null
  const offCampus = nearestAnywhere !== null && nearestAnywhere > RADIUS_METRES

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: tr('aroundTitle') }} />
      <Text style={styles.intro}>{tr('aroundIntro')}</Text>

      <View style={styles.speakRow}>
        <Volume2 size={18} color={t.colors.accent} />
        <Text style={styles.speakLabel}>{tr('aroundSpeak')}</Text>
        <Switch
          value={speak}
          onValueChange={setSpeak}
          trackColor={{ false: t.colors.sunken, true: t.colors.brand }}
          thumbColor={t.colors.surface}
          accessibilityLabel={tr('aroundSpeak')}
        />
      </View>

      <View style={styles.beam} accessibilityLiveRegion="polite">
        <Compass size={28} color={t.colors.accent} strokeWidth={1.6} />
        {denied ? (
          <Text style={styles.beamText}>{tr('aroundNeedsLocation')}</Text>
        ) : offCampus && here && campusCentre ? (
          <Text style={styles.beamText}>
            {tr('helpOffCampus', { distance: formatDistance(distanceMetres(here, campusCentre)) })}
          </Text>
        ) : compassQuiet && here ? (
          <Text style={styles.beamText}>{tr('aroundNoCompass')}</Text>
        ) : pointed ? (
          <>
            <Text style={styles.overline}>{tr('aroundPointing')}</Text>
            <Text style={styles.beamName}>{pointed.name}</Text>
            <Text style={styles.beamText}>
              {formatDistance(pointed.metres)} · {tr('guidanceClockLine', { hour: pointed.clock, steps: Math.max(1, Math.round(pointed.metres / 0.7)) })}
            </Text>
          </>
        ) : (
          <Text style={styles.beamText}>{here ? tr('aroundNothing') : tr('helpLocating')}</Text>
        )}
      </View>

      {items.length > 0 && (
        <>
          <Text style={styles.overline}>{tr('aroundAllTitle')}</Text>
          {items.map((item) => (
            <View key={item.id} style={styles.item} accessible accessibilityLabel={describe(item)}>
              <View style={styles.clock}>
                <Text style={styles.clockText}>{item.clock}</Text>
              </View>
              <View style={styles.itemText}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemMeta}>{formatDistance(item.metres)}</Text>
              </View>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    content: { padding: 20, paddingBottom: 40, gap: 12 },
    intro: { ...text.small, color: t.colors.textMuted },
    speakRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 14,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    speakLabel: { ...text.bodyMd, color: t.colors.text, flex: 1 },
    beam: {
      alignItems: 'center',
      gap: 6,
      padding: 22,
      borderRadius: 20,
      backgroundColor: t.colors.brandSoft,
      minHeight: 150,
      justifyContent: 'center',
    },
    overline: { ...text.overline, color: t.colors.accent },
    beamName: { ...text.h1, color: t.colors.text, textAlign: 'center' },
    beamText: { ...text.body, color: t.colors.textMuted, textAlign: 'center' },
    item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
    clock: {
      width: 36,
      height: 36,
      borderRadius: 18,
      borderWidth: 1.5,
      borderColor: t.colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    clockText: { fontFamily: text.label.fontFamily, fontSize: 13, color: t.colors.brand },
    itemText: { flex: 1 },
    itemName: { ...text.bodyMd, color: t.colors.text },
    itemMeta: { ...text.caption, color: t.colors.textMuted },
  })
