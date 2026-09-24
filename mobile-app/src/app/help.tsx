import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import {
  Ambulance,
  Banknote,
  ChevronRight,
  DoorOpen,
  GlassWater,
  Headset,
  LocateFixed,
  Map as MapIcon,
  PhoneCall,
  Share2,
  ShieldCheck,
  Siren,
  SquareParking,
  Stethoscope,
  Toilet,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { useCampusGraph } from '@/hooks/useCampusGraph'
import { logHelpOpened } from '@/lib/wayfinding-log'
import { useBuildingFacts, useHelpPoints } from '@/hooks/useVisitData'
import { env } from '@/lib/env'
import { bearingDegrees, distanceMetres, formatDistance, type LatLng } from '@/lib/geo'
import { walkingMetresMatrix } from '@/lib/walking'
import { compassKey, useI18n, useLocalised, type StrKey } from '@/lib/i18n'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { ChoiceChip } from '@/components/ui/Chips'
import type { HelpPoint } from '@/lib/visit-data'
import type { HelpPointKind } from '@/types/database'

/**
 * India's national emergency numbers.
 *
 * Public facts, the same across the country, so they can ship in the app. A
 * campus number is different — only DSVV can give it — and comes from the
 * help_points table instead; nothing here guesses one.
 *
 *   112   the single emergency number (ERSS): police, fire, ambulance
 *   108   emergency ambulance
 *   1091  women's helpline
 */
const NATIONAL: { phone: string; label: StrKey; icon: LucideIcon }[] = [
  { phone: '112', label: 'help112', icon: Siren },
  { phone: '108', label: 'help108', icon: Ambulance },
  { phone: '1091', label: 'help1091', icon: ShieldCheck },
]

const KIND_META: Record<HelpPointKind, { icon: LucideIcon; label: StrKey }> = {
  gate: { icon: DoorOpen, label: 'kindGate' },
  help_desk: { icon: Headset, label: 'kindHelpDesk' },
  security: { icon: ShieldCheck, label: 'kindSecurity' },
  medical: { icon: Stethoscope, label: 'facilityMedical' },
  drinking_water: { icon: GlassWater, label: 'facilityDrinkingWater' },
  toilets: { icon: Toilet, label: 'facilityToilets' },
  parking: { icon: SquareParking, label: 'facilityParking' },
  atm: { icon: Banknote, label: 'facilityAtm' },
}

/** The places and people to head for, in the order someone in trouble needs them. */
const WAYFINDING_KINDS: HelpPointKind[] = ['gate', 'help_desk', 'security', 'medical']

/** Whose phone numbers come first in the call list. */
const CALL_ORDER: HelpPointKind[] = ['security', 'medical', 'help_desk', 'gate']

/**
 * The essentials. `facility` is the key ticked on a building; `kind` the help
 * point kind for the same thing standing on its own, where there is one — a
 * canteen is always inside something.
 */
const ESSENTIALS: {
  key: string
  facility: string
  kind: HelpPointKind | null
  label: StrKey
  icon: LucideIcon
}[] = [
  {
    key: 'water',
    facility: 'drinking_water',
    kind: 'drinking_water',
    label: 'facilityDrinkingWater',
    icon: GlassWater,
  },
  { key: 'toilets', facility: 'toilets', kind: 'toilets', label: 'facilityToilets', icon: Toilet },
  {
    key: 'medical',
    facility: 'medical',
    kind: 'medical',
    label: 'facilityMedical',
    icon: Stethoscope,
  },
  { key: 'food', facility: 'canteen', kind: null, label: 'facilityCanteen', icon: Utensils },
  { key: 'atm', facility: 'atm', kind: 'atm', label: 'facilityAtm', icon: Banknote },
  {
    key: 'parking',
    facility: 'parking',
    kind: 'parking',
    label: 'facilityParking',
    icon: SquareParking,
  },
]

/** Within this of a named place, the visitor is at it rather than near it. */
const AT_PLACE_METRES = 30
/** Beyond this from the campus centre, "near Shriram Bhawan" would mislead. */
const ON_CAMPUS_METRES = 1500
/** Past this, say how rough the fix is — a visitor indoors can be 50 m out. */
const ROUGH_FIX_METRES = 30
const ESSENTIALS_SHOWN = 5

type LocationStatus =
  | { status: 'checking' }
  | { status: 'off'; canAsk: boolean }
  | { status: 'locating' }
  | { status: 'found' }

interface Destination {
  key: string
  name: string
  detail: string | null
  point: LatLng
}

/**
 * Help and safety.
 *
 * For someone lost, worried or unwell on a 93-acre campus. Everything on this
 * screen works with no connection: the position comes from GPS, the places and
 * help points are cached, walking distances are worked out on the phone, a
 * phone call needs no data, and sharing a location can go by SMS.
 *
 * It asks nothing of the visitor before it helps. The emergency numbers are
 * shown whether or not location is on, and before anything has loaded.
 */
export default function HelpScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const { places } = usePlaces()
  const { byId: factsById } = useBuildingFacts()
  const { points: helpPoints } = useHelpPoints()
  const { graph } = useCampusGraph()

  const [location, setLocation] = useState<LocationStatus>({ status: 'checking' })
  const [here, setHere] = useState<(LatLng & { accuracy: number | null }) | null>(null)
  const [essential, setEssential] = useState(ESSENTIALS[0].key)

  const subscription = useRef<Location.LocationSubscription | null>(null)
  const alive = useRef(true)

  const locate = useCallback(async (ask: boolean) => {
    try {
      const permission = ask
        ? await Location.requestForegroundPermissionsAsync()
        : await Location.getForegroundPermissionsAsync()
      if (!alive.current) return
      if (!permission.granted) {
        setLocation({ status: 'off', canAsk: permission.canAskAgain })
        return
      }
      setLocation({ status: 'locating' })
      subscription.current?.remove()
      // Watched rather than read once: someone who is lost is usually moving,
      // and "near X" has to follow them.
      const watch = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 10 },
        (position) => {
          setHere({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          })
          setLocation({ status: 'found' })
        },
      )
      // The screen may have closed while the watch was being set up.
      if (alive.current) subscription.current = watch
      else watch.remove()
    } catch {
      if (alive.current) setLocation({ status: 'off', canAsk: true })
    }
  }, [])

  useEffect(() => {
    alive.current = true
    void locate(false)
    return () => {
      alive.current = false
      subscription.current?.remove()
      subscription.current = null
    }
  }, [locate])

  const centre = useMemo<LatLng>(() => ({ latitude: env.campus.lat, longitude: env.campus.lng }), [])

  const whereabouts = useMemo(() => {
    if (!here) return null
    const fromCampus = distanceMetres(here, centre)
    if (fromCampus > ON_CAMPUS_METRES) return { offCampus: fromCampus, nearest: null }
    let nearest: { name: string; metres: number; bearing: number } | null = null
    for (const place of places) {
      const metres = distanceMetres(place, here)
      if (!nearest || metres < nearest.metres) {
        nearest = {
          name: localised(place.name, place.nameHi) ?? place.name,
          metres,
          // From the place to the visitor: "120 m north-east of it".
          bearing: bearingDegrees(place, here),
        }
      }
    }
    return { offCampus: null, nearest }
  }, [here, centre, places, localised])

  // Once per visit to this screen, and only on campus: where people feel
  // lost enough to open Help, rounded to about 20 m — the dashboard's
  // wayfinding page shows the corners of the campus where this happens most.
  const helpLoggedRef = useRef(false)
  useEffect(() => {
    if (helpLoggedRef.current || !here || !whereabouts || whereabouts.offCampus !== null) return
    helpLoggedRef.current = true
    logHelpOpened(here)
  }, [here, whereabouts])

  // Everything that can be walked to, in one list, so one walking-distance
  // pass from the visitor covers the lot.
  const destinations = useMemo(() => {
    const byKey = new Map<string, Destination>()
    for (const point of helpPoints) {
      if (point.latitude === null || point.longitude === null) continue
      byKey.set(`point:${point.id}`, {
        key: `point:${point.id}`,
        name: localised(point.name, point.nameHi) ?? point.name,
        detail: localised(point.note, point.noteHi) ?? localised(point.hours, point.hoursHi),
        point: { latitude: point.latitude, longitude: point.longitude },
      })
    }
    for (const place of places) {
      if (place.kind !== 'building') continue
      byKey.set(`building:${place.id}`, {
        key: `building:${place.id}`,
        name: localised(place.name, place.nameHi) ?? place.name,
        detail: tr('helpInBuilding'),
        point: { latitude: place.latitude, longitude: place.longitude },
      })
    }
    return byKey
  }, [helpPoints, places, localised, tr])

  const distances = useMemo(() => {
    const result = new Map<string, number>()
    if (!here || whereabouts?.offCampus) return result
    const list = [...destinations.values()]
    const [row] = walkingMetresMatrix(
      graph,
      [here],
      list.map((destination) => destination.point),
    )
    list.forEach((destination, index) => result.set(destination.key, row[index]))
    return result
  }, [here, whereabouts, destinations, graph])

  /** Nearest first when the visitor's position is known; by name otherwise. */
  const sortByReach = useCallback(
    (keys: string[]) =>
      keys
        .map((key) => destinations.get(key))
        .filter((destination): destination is Destination => Boolean(destination))
        .sort((a, b) => {
          const da = distances.get(a.key)
          const db = distances.get(b.key)
          if (da !== undefined && db !== undefined) return da - db
          return a.name.localeCompare(b.name)
        }),
    [destinations, distances],
  )

  const wayfinding = useMemo(
    () =>
      WAYFINDING_KINDS.flatMap((kind) => {
        const [nearest] = sortByReach(
          helpPoints.filter((point) => point.kind === kind).map((point) => `point:${point.id}`),
        )
        return nearest ? [{ kind, destination: nearest }] : []
      }),
    [helpPoints, sortByReach],
  )

  const campusContacts = useMemo(
    () =>
      helpPoints
        .filter((point): point is HelpPoint & { phone: string } => Boolean(point.phone))
        .sort((a, b) => {
          const rank = (kind: HelpPointKind) => {
            const index = CALL_ORDER.indexOf(kind)
            return index === -1 ? CALL_ORDER.length : index
          }
          return rank(a.kind) - rank(b.kind) || a.name.localeCompare(b.name)
        }),
    [helpPoints],
  )

  const chosenEssential = ESSENTIALS.find((item) => item.key === essential) ?? ESSENTIALS[0]
  const essentials = useMemo(() => {
    const keys: string[] = []
    for (const place of places) {
      if (place.kind !== 'building') continue
      if (factsById.get(place.id)?.facilities.includes(chosenEssential.facility)) {
        keys.push(`building:${place.id}`)
      }
    }
    for (const point of helpPoints) {
      if (chosenEssential.kind && point.kind === chosenEssential.kind) keys.push(`point:${point.id}`)
    }
    return sortByReach(keys).slice(0, ESSENTIALS_SHOWN)
  }, [places, factsById, helpPoints, chosenEssential, sortByReach])

  function walkTo(destination: Destination) {
    router.push({
      pathname: '/navigate',
      params: {
        lat: String(destination.point.latitude),
        lng: String(destination.point.longitude),
        name: destination.name,
      },
    })
  }

  function call(phone: string) {
    Linking.openURL(`tel:${phone.replace(/[\s-]/g, '')}`).catch(() =>
      Alert.alert(tr('helpCallFailed')),
    )
  }

  function shareLocation() {
    if (!here) return
    const link = `https://maps.google.com/?q=${here.latitude.toFixed(6)},${here.longitude.toFixed(6)}`
    const near = whereabouts?.nearest
    Share.share({
      message: near ? tr('helpShareNear', { name: near.name, link }) : tr('helpShareBare', { link }),
    }).catch(() => undefined)
  }

  const distanceLabel = (key: string) => {
    const metres = distances.get(key)
    return metres === undefined ? null : formatDistance(metres)
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: tr('helpTitle') }} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Where you are */}
        <Text style={styles.label}>{tr('helpWhereTitle')}</Text>
        <View style={styles.card}>
          <View style={styles.whereHead}>
            <View style={styles.iconTile}>
              <LocateFixed size={20} color={t.colors.accent} strokeWidth={1.7} />
            </View>
            <View style={styles.flex}>
              {location.status === 'found' && whereabouts ? (
                whereabouts.offCampus !== null ? (
                  <Text style={styles.whereTitle}>
                    {tr('helpOffCampus', { distance: formatDistance(whereabouts.offCampus) })}
                  </Text>
                ) : whereabouts.nearest ? (
                  <>
                    <Text style={styles.whereTitle}>
                      {tr(whereabouts.nearest.metres <= AT_PLACE_METRES ? 'helpAt' : 'helpNear', {
                        name: whereabouts.nearest.name,
                      })}
                    </Text>
                    {whereabouts.nearest.metres > AT_PLACE_METRES && (
                      <Text style={styles.whereBody}>
                        {tr('helpOffset', {
                          distance: formatDistance(whereabouts.nearest.metres),
                          direction: tr(compassKey(whereabouts.nearest.bearing)),
                        })}
                      </Text>
                    )}
                  </>
                ) : null
              ) : location.status === 'off' ? (
                <Text style={styles.whereBody}>{tr('helpLocationOff')}</Text>
              ) : (
                <Text style={styles.whereBody}>{tr('helpLocating')}</Text>
              )}
              {here && here.accuracy !== null && here.accuracy > ROUGH_FIX_METRES && (
                <Text style={styles.whereHint}>
                  {tr('helpAccuracy', { metres: Math.round(here.accuracy) })}
                </Text>
              )}
            </View>
          </View>

          {location.status === 'off' ? (
            <ActionButton
              icon={LocateFixed}
              label={location.canAsk ? tr('helpTurnOnLocation') : tr('openSettings')}
              onPress={() =>
                location.canAsk ? void locate(true) : void Linking.openSettings()
              }
            />
          ) : (
            <View style={styles.actions}>
              <ActionButton
                icon={Share2}
                label={tr('helpShareLocation')}
                onPress={shareLocation}
                disabled={!here}
              />
              <ActionButton
                icon={MapIcon}
                label={tr('helpShowOnMap')}
                onPress={() => router.push('/map')}
              />
            </View>
          )}
        </View>

        {/* Find your way: only what staff have pinned; nothing is guessed. */}
        {wayfinding.length > 0 && (
          <>
            <Text style={styles.label}>{tr('helpFindTitle')}</Text>
            <View style={styles.group}>
              {wayfinding.map(({ kind, destination }, index) => (
                <Row
                  key={destination.key}
                  icon={KIND_META[kind].icon}
                  eyebrow={tr(KIND_META[kind].label)}
                  title={destination.name}
                  detail={destination.detail}
                  trailing={distanceLabel(destination.key)}
                  onPress={() => walkTo(destination)}
                  accessibilityLabel={`${tr(KIND_META[kind].label)}: ${destination.name}. ${tr('helpWalk')}`}
                  first={index === 0}
                />
              ))}
            </View>
          </>
        )}

        {/* Call for help */}
        <Text style={styles.label}>{tr('helpCallTitle')}</Text>
        {campusContacts.length > 0 && (
          <>
            <Text style={styles.groupLabel}>{tr('helpOnCampus')}</Text>
            <View style={styles.group}>
              {campusContacts.map((point, index) => {
                const name = localised(point.name, point.nameHi) ?? point.name
                return (
                  <Row
                    key={point.id}
                    icon={KIND_META[point.kind].icon}
                    title={name}
                    detail={localised(point.hours, point.hoursHi)}
                    trailing={point.phone}
                    trailingIcon={PhoneCall}
                    onPress={() => call(point.phone)}
                    accessibilityLabel={tr('helpCallA11y', { name, phone: point.phone })}
                    first={index === 0}
                  />
                )
              })}
            </View>
          </>
        )}
        <Text style={styles.groupLabel}>{tr('helpNational')}</Text>
        <View style={styles.group}>
          {NATIONAL.map((line, index) => (
            <Row
              key={line.phone}
              icon={line.icon}
              iconColor={index === 0 ? t.colors.danger : undefined}
              title={line.phone}
              detail={tr(line.label)}
              trailingIcon={PhoneCall}
              onPress={() => call(line.phone)}
              accessibilityLabel={tr('helpCallA11y', { name: tr(line.label), phone: line.phone })}
              first={index === 0}
              strong
            />
          ))}
        </View>

        {/* Nearest essentials */}
        <Text style={styles.label}>{tr('helpEssentialsTitle')}</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {ESSENTIALS.map((item) => (
            <ChoiceChip
              key={item.key}
              label={tr(item.label)}
              selected={item.key === essential}
              onPress={() => setEssential(item.key)}
            />
          ))}
        </View>
        {essentials.length === 0 ? (
          <Text style={styles.note}>{tr('helpNoneListed')}</Text>
        ) : (
          <View style={[styles.group, styles.essentials]}>
            {essentials.map((destination, index) => (
              <Row
                key={destination.key}
                icon={chosenEssential.icon}
                title={destination.name}
                detail={destination.detail}
                trailing={distanceLabel(destination.key)}
                onPress={() => walkTo(destination)}
                accessibilityLabel={`${destination.name}. ${tr('helpWalk')}`}
                first={index === 0}
              />
            ))}
          </View>
        )}
        {essentials.length > 1 && distances.size === 0 && (
          <Text style={styles.note}>{tr('helpDistanceHint')}</Text>
        )}
      </ScrollView>
    </View>
  )
}

function ActionButton({
  icon: Icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.action,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={17} color={t.colors.accent} strokeWidth={1.8} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  )
}

function Row({
  icon: Icon,
  iconColor,
  eyebrow,
  title,
  detail,
  trailing,
  trailingIcon: TrailingIcon = ChevronRight,
  onPress,
  accessibilityLabel,
  first,
  strong = false,
}: {
  icon: LucideIcon
  iconColor?: string
  eyebrow?: string
  title: string
  detail?: string | null
  trailing?: string | null
  trailingIcon?: LucideIcon
  onPress: () => void
  accessibilityLabel: string
  first: boolean
  strong?: boolean
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.row, !first && styles.rowDivider, pressed && styles.rowPressed]}
    >
      <View style={styles.iconTile}>
        <Icon size={19} color={iconColor ?? t.colors.accent} strokeWidth={1.7} />
      </View>
      <View style={styles.flex}>
        {eyebrow && <Text style={styles.rowEyebrow}>{eyebrow}</Text>}
        <Text style={strong ? styles.rowTitleStrong : styles.rowTitle} numberOfLines={2}>
          {title}
        </Text>
        {detail ? (
          <Text style={styles.rowDetail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing ? <Text style={styles.rowTrailing}>{trailing}</Text> : null}
      <TrailingIcon size={17} color={t.colors.accent} strokeWidth={1.8} />
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    content: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 36 },
    flex: { flex: 1 },
    label: { ...text.overline, color: t.colors.accent, marginTop: 22, marginBottom: 10 },
    groupLabel: { ...text.captionMd, color: t.colors.textMuted, marginBottom: 6, marginTop: 4 },
    card: {
      padding: 16,
      borderRadius: 18,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      gap: 14,
    },
    whereHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    whereTitle: { ...text.h3, color: t.colors.text },
    whereBody: { ...text.small, color: t.colors.textMuted, marginTop: 2 },
    whereHint: { ...text.caption, color: t.colors.textSubtle, marginTop: 4 },
    actions: { flexDirection: 'row', gap: 10 },
    action: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 10,
      borderRadius: 12,
      backgroundColor: t.colors.accentSoft,
    },
    actionText: { ...text.smallMd, color: t.colors.text },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.85 },
    group: {
      borderRadius: 18,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      overflow: 'hidden',
      marginBottom: 10,
    },
    essentials: { marginTop: 12 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      minHeight: 60,
    },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border },
    rowPressed: { backgroundColor: t.colors.surfaceAlt },
    iconTile: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.accentSoft,
    },
    rowEyebrow: { ...text.overline, color: t.colors.textMuted },
    rowTitle: { ...text.bodyMd, color: t.colors.text },
    rowTitleStrong: { ...text.h2, color: t.colors.text },
    rowDetail: { ...text.caption, color: t.colors.textMuted, marginTop: 2 },
    rowTrailing: { ...text.captionMd, color: t.colors.textMuted },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    note: { ...text.small, color: t.colors.textMuted, marginTop: 12 },
  })
