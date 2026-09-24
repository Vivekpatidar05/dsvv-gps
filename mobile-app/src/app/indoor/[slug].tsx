import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import * as Speech from 'expo-speech'
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import {
  Accessibility,
  ArrowDown,
  ArrowUp,
  DoorOpen,
  Footprints,
  MapPin,
  Navigation,
} from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { useCachedQuery } from '@/hooks/useCachedQuery'
import { useIndoor } from '@/hooks/useCampusExtras'
import { useIndoorWalk } from '@/hooks/useIndoorWalk'
import { fetchBuildingBySlug } from '@/lib/details'
import {
  buildIndoorGraph,
  entranceDistances,
  findIndoorRoute,
  floorsOf,
  type IndoorPlaceData,
  type IndoorRoute,
} from '@/lib/indoor'
import { DESTINATION_KINDS, INDOOR_KIND_KEYS, VIA_KEYS, floorLabel } from '@/lib/indoor-labels'
import { distanceMetres, formatDistance, type LatLng } from '@/lib/geo'
import { bcp47For } from '@/lib/nav-voice'
import { useI18n, useLocalised } from '@/lib/i18n'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { SearchField } from '@/components/ui/SearchField'
import { ChoiceChip } from '@/components/ui/Chips'
import { Button } from '@/components/ui/Button'

/** Within this of the end of the last leg, the room is reached. */
const ARRIVE_METRES = 3
/** The walk outside to an entrance is counted this much longer than a straight line. */
const OUTSIDE_DETOUR = 1.3
const KEEP_AWAKE_TAG = 'dsvv-gps-indoor'

/** The point `metres` along a line of [lng, lat] pairs, clamped to its ends. */
function pointAlong(line: [number, number][], metres: number): [number, number] | null {
  if (line.length === 0) return null
  let left = Math.max(0, metres)
  for (let index = 1; index < line.length; index += 1) {
    const a = line[index - 1]
    const b = line[index]
    const length = distanceMetres({ latitude: a[1], longitude: a[0] }, { latitude: b[1], longitude: b[0] })
    if (left <= length && length > 0) {
      const t = left / length
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    left -= length
  }
  return line[line.length - 1]
}

/**
 * Inside a building: its floor plans, its rooms, and the way to a room's
 * door — see lib/indoor.ts for how the route is found.
 *
 * Reached from the building's page ("Find a room"), and from the navigation
 * screen when a walk to a room arrives at the building's entrance, which is
 * where the guided part indoors begins.
 */
export default function IndoorScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr, lang } = useI18n()
  const localised = useLocalised()
  const params = useLocalSearchParams<{
    slug: string
    room?: string
    entrance?: string
    accessible?: string
    start?: string
  }>()
  const cameraRef = useRef<Mapbox.Camera>(null)

  const buildingQuery = useCachedQuery(params.slug ? `building:${params.slug}` : null, () =>
    fetchBuildingBySlug(params.slug),
  )
  const building = buildingQuery.data ?? null
  const { byBuilding, loading: indoorLoading } = useIndoor()
  const indoor = building ? (byBuilding.get(building.id) ?? null) : null

  const graph = useMemo(() => (indoor ? buildIndoorGraph(indoor) : null), [indoor])
  const floors = useMemo(() => (indoor ? floorsOf(indoor) : []), [indoor])

  const [chosenFloor, setChosenFloor] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [roomId, setRoomId] = useState<string | null>(params.room || null)
  const [stepFree, setStepFree] = useState(params.accessible === '1')
  const [entranceChoice, setEntranceChoice] = useState<string | null>(params.entrance || null)
  const [here, setHere] = useState<LatLng | null>(null)
  /** Index of the leg being walked, while being guided; null otherwise. */
  const [leg, setLeg] = useState<number | null>(null)
  const [arrived, setArrived] = useState(false)

  // Where the visitor is outside, only to pick the nearer entrance.
  useEffect(() => {
    let cancelled = false
    Location.getForegroundPermissionsAsync()
      .then(({ granted }) => (granted ? Location.getLastKnownPositionAsync() : null))
      .then((position) => {
        if (!cancelled && position) setHere(position.coords)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const nameOf = useCallback(
    (place: IndoorPlaceData) =>
      localised(place.name, place.nameHi) ?? tr(INDOOR_KIND_KEYS[place.kind]),
    [localised, tr],
  )

  const room = indoor?.places.find((place) => place.id === roomId) ?? null
  const entrances = useMemo(
    () => (indoor ? indoor.places.filter((place) => place.kind === 'entrance') : []),
    [indoor],
  )
  const entranceName = useCallback(
    (entrance: IndoorPlaceData) =>
      localised(entrance.name, entrance.nameHi) ??
      `${tr('indoorKindEntrance')} ${entrances.indexOf(entrance) + 1}`,
    [entrances, localised, tr],
  )

  // Entrances that reach the room, best first: the visitor's choice, or the
  // one with the least walking outside and in together.
  const reachable = useMemo(() => {
    if (!graph || !indoor || !room) return []
    return entranceDistances(graph, indoor, room.id, stepFree)
      .map((entry) => ({
        ...entry,
        total:
          entry.metres +
          (here ? distanceMetres(here, entry.entrance) * OUTSIDE_DETOUR : 0),
      }))
      .sort((a, b) => a.total - b.total)
  }, [graph, indoor, room, stepFree, here])
  const entrance =
    reachable.find((entry) => entry.entrance.id === entranceChoice)?.entrance ??
    reachable[0]?.entrance ??
    null

  const route: IndoorRoute | null = useMemo(
    () =>
      graph && room && entrance
        ? findIndoorRoute(graph, entrance.id, room.id, { requireAccessible: stepFree })
        : null,
    [graph, room, entrance, stepFree],
  )

  const guiding = leg !== null && route !== null
  const walk = useIndoorWalk(guiding, route?.legs[0]?.floor ?? 0)
  // Stable callbacks, so the effects below do not re-run on every reading.
  const { restartDistance, setFloor: setWalkFloor } = walk
  const currentLeg = guiding ? route.legs[leg] : null

  const shownFloor =
    currentLeg?.floor ??
    chosenFloor ??
    (room ? room.floor : floors.includes(0) ? 0 : (floors[0] ?? 0))

  // ------------------------------------------------------------ guidance

  const say = useCallback(
    (line: string) => {
      Speech.stop().catch(() => undefined)
      Speech.speak(line, { language: bcp47For(lang), rate: 0.98 })
    },
    [lang],
  )

  const legInstruction = useCallback(
    (index: number): string => {
      if (!route || !room) return ''
      const walkLine = tr('indoorLegWalk', { distance: formatDistance(route.legs[index].metres) })
      const change = route.changes[index]
      if (!change) return `${walkLine}. ${tr('indoorArrive', { name: nameOf(room) })}.`
      const floorName = floorLabel(change.toFloor, tr)
      const via = tr(VIA_KEYS[change.via])
      const changeLine =
        change.toFloor > change.fromFloor
          ? tr('indoorChangeUp', { via, floor: floorName })
          : tr('indoorChangeDown', { via, floor: floorName })
      return `${walkLine}. ${changeLine}.`
    },
    [route, room, tr, nameOf],
  )

  const beginLeg = useCallback(
    (index: number) => {
      if (!route) return
      restartDistance()
      setWalkFloor(route.legs[index].floor)
      setLeg(index)
      say(legInstruction(index))
    },
    [route, restartDistance, setWalkFloor, say, legInstruction],
  )

  const startGuiding = useCallback(() => {
    if (!route) return
    setArrived(false)
    beginLeg(0)
  }, [route, beginLeg])

  const stopGuiding = useCallback(() => {
    setLeg(null)
    Speech.stop().catch(() => undefined)
  }, [])

  // Arriving from the navigation screen at the entrance: start at once.
  const startedRef = useRef(false)
  useEffect(() => {
    if (params.start !== '1' || startedRef.current || !route) return
    startedRef.current = true
    startGuiding()
  }, [params.start, route, startGuiding])

  // The barometer says the next leg's floor has been reached.
  useEffect(() => {
    if (!guiding || leg === null || !route || walk.floor === null) return
    const next = route.legs[leg + 1]
    if (next && walk.floor === next.floor) beginLeg(leg + 1)
  }, [guiding, leg, route, walk.floor, beginLeg])

  // The end of the last leg.
  useEffect(() => {
    if (!guiding || leg === null || !route || !room || arrived) return
    if (leg !== route.legs.length - 1) return
    if (walk.metres >= route.legs[leg].metres - ARRIVE_METRES) {
      setArrived(true)
      say(tr('indoorArrive', { name: nameOf(room) }))
    }
  }, [guiding, leg, route, room, arrived, walk.metres, say, tr, nameOf])

  useEffect(() => {
    if (!guiding) return
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined)
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined)
    }
  }, [guiding])

  useEffect(() => () => void Speech.stop().catch(() => undefined), [])

  const advance = useCallback(() => {
    if (!route || leg === null || !room) return
    if (leg >= route.legs.length - 1) {
      setArrived(true)
      say(tr('indoorArrive', { name: nameOf(room) }))
      return
    }
    beginLeg(leg + 1)
  }, [route, leg, room, beginLeg, say, tr, nameOf])

  // ----------------------------------------------------------------- map

  const bounds = useMemo(() => {
    if (!indoor) return null
    const points: [number, number][] = [
      ...indoor.places.map((place): [number, number] => [place.longitude, place.latitude]),
      ...indoor.corridors.flatMap((corridor) => corridor.points),
      ...indoor.plans.flatMap((plan) => plan.corners),
    ]
    if (points.length === 0) return null
    const lngs = points.map((point) => point[0])
    const lats = points.map((point) => point[1])
    return {
      ne: [Math.max(...lngs), Math.max(...lats)] as [number, number],
      sw: [Math.min(...lngs), Math.min(...lats)] as [number, number],
    }
  }, [indoor])

  useEffect(() => {
    if (!bounds) return
    const timer = setTimeout(
      () => cameraRef.current?.fitBounds(bounds.ne, bounds.sw, [40, 40, 40, 40], 600),
      250,
    )
    return () => clearTimeout(timer)
  }, [bounds])

  const plan = indoor?.plans.find((entry) => entry.floor === shownFloor) ?? null
  const corridorShape = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: (indoor?.corridors ?? [])
        .filter((corridor) => corridor.floor === shownFloor)
        .map((corridor) => ({
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'LineString' as const, coordinates: corridor.points },
        })),
    }),
    [indoor, shownFloor],
  )
  const legLine = route?.legs.find((entry, index) =>
    guiding ? index === leg : entry.floor === shownFloor,
  )?.line
  const puck = guiding && currentLeg ? pointAlong(currentLeg.line, walk.metres) : null

  const onFloor = (indoor?.places ?? []).filter(
    (place) => place.floor === shownFloor && DESTINATION_KINDS.has(place.kind),
  )

  // ---------------------------------------------------------------- lists

  const destinations = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (indoor?.places ?? [])
      .filter((place) => DESTINATION_KINDS.has(place.kind))
      .filter(
        (place) =>
          !term ||
          (place.name ?? '').toLowerCase().includes(term) ||
          (place.nameHi ?? '').toLowerCase().includes(term) ||
          tr(INDOOR_KIND_KEYS[place.kind]).toLowerCase().includes(term),
      )
      .sort((a, b) => a.floor - b.floor || (a.name ?? '').localeCompare(b.name ?? ''))
  }, [indoor, search, tr])

  const displayName = building ? (localised(building.name, building.name_hi) ?? building.name) : ''

  // ----------------------------------------------------------------- view

  if (buildingQuery.loading || (indoorLoading && !indoor)) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ title: tr('insideTitle') }} />
        <ActivityIndicator color={t.colors.brand} />
      </View>
    )
  }

  if (!building || !indoor || (indoor.places.length === 0 && indoor.corridors.length === 0)) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ title: building ? tr('indoorTitle', { name: displayName }) : tr('insideTitle') }} />
        <Text style={styles.empty}>{tr('indoorNoMap')}</Text>
      </View>
    )
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: tr('indoorTitle', { name: displayName }) }} />

      <View style={styles.mapFrame}>
        <Mapbox.MapView
          style={StyleSheet.absoluteFill}
          styleURL={t.mode === 'dark' ? Mapbox.StyleURL.Dark : Mapbox.StyleURL.Light}
          scaleBarEnabled={false}
          logoEnabled
          attributionEnabled
          pitchEnabled={false}
        >
          <Mapbox.Camera
            ref={cameraRef}
            defaultSettings={{
              centerCoordinate: [building.longitude, building.latitude],
              zoomLevel: 19,
            }}
          />
          {plan && (
            <Mapbox.ImageSource
              id={`plan-${plan.id}`}
              url={plan.imageUrl}
              coordinates={[
                plan.corners[0],
                plan.corners[1],
                plan.corners[2],
                plan.corners[3],
              ]}
            >
              <Mapbox.RasterLayer id={`plan-layer-${plan.id}`} style={{ rasterOpacity: 0.85 }} />
            </Mapbox.ImageSource>
          )}
          <Mapbox.ShapeSource id="corridors" shape={corridorShape}>
            <Mapbox.LineLayer
              id="corridors-line"
              style={{
                lineColor: t.colors.borderStrong,
                lineWidth: 5,
                lineOpacity: 0.7,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          </Mapbox.ShapeSource>
          {legLine && legLine.length > 1 && (
            <Mapbox.ShapeSource
              id="indoor-route"
              shape={{
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: legLine },
              }}
            >
              <Mapbox.LineLayer
                id="indoor-route-line"
                style={{ lineColor: t.colors.brand, lineWidth: 6, lineCap: 'round', lineJoin: 'round' }}
              />
            </Mapbox.ShapeSource>
          )}
          {onFloor.map((place) => (
            <Mapbox.MarkerView
              key={place.id}
              id={`room-${place.id}`}
              coordinate={[place.longitude, place.latitude]}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <Pressable
                onPress={() => setRoomId(place.id)}
                style={[styles.roomTag, place.id === roomId && styles.roomTagOn]}
                accessibilityRole="button"
                accessibilityLabel={nameOf(place)}
              >
                <Text
                  style={[styles.roomTagText, place.id === roomId && styles.roomTagTextOn]}
                  numberOfLines={1}
                >
                  {nameOf(place)}
                </Text>
              </Pressable>
            </Mapbox.MarkerView>
          ))}
          {puck && (
            <Mapbox.MarkerView id="indoor-puck" coordinate={puck} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={styles.puck} />
            </Mapbox.MarkerView>
          )}
        </Mapbox.MapView>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!guiding && (
          <View style={styles.chips} accessibilityRole="radiogroup">
            {floors.map((floor) => (
              <ChoiceChip
                key={floor}
                label={floorLabel(floor, tr)}
                selected={shownFloor === floor}
                onPress={() => setChosenFloor(floor)}
              />
            ))}
          </View>
        )}

        {guiding && route && room && currentLeg ? (
          <View style={styles.card} accessibilityLiveRegion="polite">
            <Text style={styles.overline}>
              {walk.floor !== null
                ? `${tr('indoorOnFloor', { floor: floorLabel(walk.floor, tr) })} · ${tr('indoorFloorAuto')}`
                : tr('indoorOnFloor', { floor: floorLabel(currentLeg.floor, tr) })}
            </Text>
            {arrived ? (
              <>
                <Text style={styles.big}>{tr('indoorDone')}</Text>
                <Text style={styles.body}>{tr('indoorArrive', { name: nameOf(room) })}</Text>
                <Button label={tr('done')} onPress={stopGuiding} fullWidth style={styles.spaced} />
              </>
            ) : (
              <>
                <Text style={styles.big}>{legInstruction(leg ?? 0)}</Text>
                <Text style={styles.body}>
                  {tr('indoorToGo', {
                    distance: formatDistance(Math.max(0, currentLeg.metres - walk.metres)),
                  })}
                </Text>
                <View style={styles.row}>
                  {route.legs[(leg ?? 0) + 1] && (
                    <Button
                      label={tr('indoorImOn', { floor: floorLabel(route.legs[(leg ?? 0) + 1].floor, tr) })}
                      variant="primary"
                      icon={
                        route.legs[(leg ?? 0) + 1].floor > currentLeg.floor ? (
                          <ArrowUp size={16} color={t.colors.onBrand} />
                        ) : (
                          <ArrowDown size={16} color={t.colors.onBrand} />
                        )
                      }
                      onPress={advance}
                      style={styles.grow}
                    />
                  )}
                  {!route.legs[(leg ?? 0) + 1] && (
                    <Button label={tr('indoorNext')} variant="primary" onPress={advance} style={styles.grow} />
                  )}
                  <Button label={tr('planEnd')} variant="secondary" onPress={stopGuiding} style={styles.grow} />
                </View>
              </>
            )}
          </View>
        ) : room ? (
          <View style={styles.card}>
            <Text style={styles.overline}>
              {tr(INDOOR_KIND_KEYS[room.kind])} · {floorLabel(room.floor, tr)}
            </Text>
            <Text style={styles.big}>{nameOf(room)}</Text>

            <View style={styles.switchRow}>
              <Accessibility size={18} color={t.colors.accent} />
              <Text style={styles.switchLabel}>{tr('stepFreeRoute')}</Text>
              <Switch
                value={stepFree}
                onValueChange={setStepFree}
                trackColor={{ false: t.colors.sunken, true: t.colors.brand }}
                thumbColor={t.colors.surface}
                accessibilityLabel={tr('stepFreeRoute')}
              />
            </View>

            {entrances.length === 0 ? (
              <Text style={styles.body}>{tr('indoorNoEntrance')}</Text>
            ) : !route || !entrance ? (
              <Text style={styles.body}>{tr(stepFree ? 'indoorNoStepFree' : 'indoorNoRoute')}</Text>
            ) : (
              <>
                {reachable.length > 1 && (
                  <View style={styles.chips} accessibilityRole="radiogroup">
                    {reachable.map((entry) => (
                      <ChoiceChip
                        key={entry.entrance.id}
                        label={tr('indoorFrom', { entrance: entranceName(entry.entrance) })}
                        selected={entry.entrance.id === entrance.id}
                        onPress={() => setEntranceChoice(entry.entrance.id)}
                      />
                    ))}
                  </View>
                )}
                <View style={styles.steps}>
                  {route.legs.map((entry, index) => (
                    <View key={index} style={styles.stepRow}>
                      <Footprints size={15} color={t.colors.textMuted} />
                      <Text style={styles.stepText}>
                        {floorLabel(entry.floor, tr)}: {tr('indoorLegWalk', { distance: formatDistance(entry.metres) })}
                      </Text>
                      {route.changes[index] && (
                        <View style={styles.changeRow}>
                          {route.changes[index].toFloor > route.changes[index].fromFloor ? (
                            <ArrowUp size={15} color={t.colors.accent} />
                          ) : (
                            <ArrowDown size={15} color={t.colors.accent} />
                          )}
                          <Text style={styles.stepText}>
                            {route.changes[index].toFloor > route.changes[index].fromFloor
                              ? tr('indoorChangeUp', {
                                  via: tr(VIA_KEYS[route.changes[index].via]),
                                  floor: floorLabel(route.changes[index].toFloor, tr),
                                })
                              : tr('indoorChangeDown', {
                                  via: tr(VIA_KEYS[route.changes[index].via]),
                                  floor: floorLabel(route.changes[index].toFloor, tr),
                                })}
                          </Text>
                        </View>
                      )}
                    </View>
                  ))}
                </View>
                <View style={styles.row}>
                  <Button
                    label={tr('indoorWalkFirst')}
                    variant="secondary"
                    icon={<Navigation size={16} color={t.colors.text} />}
                    onPress={() =>
                      router.push({
                        pathname: '/navigate',
                        params: {
                          lat: String(entrance.latitude),
                          lng: String(entrance.longitude),
                          name: entranceName(entrance),
                          building: params.slug,
                          room: room.id,
                          roomName: nameOf(room),
                          entrance: entrance.id,
                          accessible: stepFree ? '1' : '0',
                          id: building.id,
                          kind: 'building',
                        },
                      })
                    }
                    style={styles.grow}
                  />
                  <Button
                    label={tr('indoorStart')}
                    variant="primary"
                    icon={<DoorOpen size={16} color={t.colors.onBrand} />}
                    onPress={startGuiding}
                    style={styles.grow}
                  />
                </View>
              </>
            )}
          </View>
        ) : null}

        {!guiding && (
          <>
            <View style={styles.searchWrap}>
              <SearchField value={search} onChange={setSearch} placeholder={tr('indoorSearch')} />
            </View>
            {destinations.length === 0 ? (
              <Text style={styles.body}>{tr('indoorNoMatch')}</Text>
            ) : (
              destinations.map((place) => (
                <Pressable
                  key={place.id}
                  onPress={() => {
                    setRoomId(place.id)
                    setChosenFloor(place.floor)
                  }}
                  style={[styles.placeRow, place.id === roomId && styles.placeRowOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: place.id === roomId }}
                >
                  <MapPin size={16} color={place.id === roomId ? t.colors.brand : t.colors.textMuted} />
                  <View style={styles.placeText}>
                    <Text style={styles.placeName}>{nameOf(place)}</Text>
                    <Text style={styles.placeMeta}>
                      {tr(INDOOR_KIND_KEYS[place.kind])} · {floorLabel(place.floor, tr)}
                    </Text>
                  </View>
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    centre: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      backgroundColor: t.colors.bg,
    },
    empty: { ...text.body, color: t.colors.textMuted, textAlign: 'center' },
    mapFrame: { height: 290, backgroundColor: t.colors.sunken },
    content: { padding: 18, paddingBottom: 40, gap: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    card: {
      padding: 16,
      borderRadius: 18,
      backgroundColor: t.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.colors.border,
      gap: 8,
    },
    overline: { ...text.overline, color: t.colors.accent },
    big: { ...text.h2, color: t.colors.text },
    body: { ...text.small, color: t.colors.textMuted },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
    switchLabel: { ...text.bodyMd, color: t.colors.text, flex: 1 },
    steps: { gap: 8, marginTop: 4 },
    stepRow: { gap: 6 },
    changeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 22 },
    stepText: { ...text.small, color: t.colors.text, flexShrink: 1 },
    row: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
    grow: { flexGrow: 1, flexBasis: 140 },
    spaced: { marginTop: 8 },
    searchWrap: { marginHorizontal: -16 },
    placeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 14,
      backgroundColor: t.colors.surface,
    },
    placeRowOn: { backgroundColor: t.colors.brandSoft },
    placeText: { flex: 1 },
    placeName: { ...text.bodyMd, color: t.colors.text },
    placeMeta: { ...text.caption, color: t.colors.textMuted, marginTop: 2 },
    roomTag: {
      maxWidth: 140,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: t.colors.raised,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    roomTagOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
    roomTagText: { fontFamily: text.caption.fontFamily, fontSize: 11, color: t.colors.text },
    roomTagTextOn: { color: t.colors.onBrand },
    puck: {
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: t.colors.info,
      borderWidth: 3,
      borderColor: t.colors.onBrand,
    },
  })
