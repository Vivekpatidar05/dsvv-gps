import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import { Accessibility, Check, Clock, Footprints, Sparkles } from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { useCampusGraph } from '@/hooks/useCampusGraph'
import { useBuildingFacts, useHelpPoints } from '@/hooks/useVisitData'
import { useLearning } from '@/hooks/useLearning'
import { env } from '@/lib/env'
import { distanceMetres, formatDistance, type LatLng } from '@/lib/geo'
import { walkingMetresMatrix } from '@/lib/walking'
import { learnedStayMinutes, paceOf, popularityBonus } from '@/lib/learning'
import { usePaceRecord } from '@/lib/pace-store'
import {
  DEFAULT_INTERESTS,
  INTERESTS,
  formatClock,
  interestOf,
  planVisit,
  valueOf,
  visitMinutesOf,
  weekdayKey,
  whyLeftOut,
  windowFor,
  type Interest,
  type PlanCandidate,
  type TimeWindow,
} from '@/lib/visit-planner'
import { useI18n, useLocalised, type StrKey } from '@/lib/i18n'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { ChoiceChip } from '@/components/ui/Chips'
import { Button } from '@/components/ui/Button'
import type { Place } from '@/lib/places'

const BUDGETS: { minutes: number; label: StrKey }[] = [
  { minutes: 30, label: 'planTime30' },
  { minutes: 60, label: 'planTime60' },
  { minutes: 120, label: 'planTime120' },
  { minutes: 240, label: 'planTime240' },
]

const INTEREST_LABEL: Record<Interest, StrKey> = {
  spiritual: 'interestSpiritual',
  learning: 'interestLearning',
  nature: 'interestNature',
  photo: 'interestPhoto',
  campus: 'interestCampus',
}

/**
 * Further than this from the campus centre, "where I am" is not somewhere a
 * campus walk can start — the visitor is planning ahead from home or a hotel —
 * so the choice is not offered and a gate or the centre is used instead.
 */
const ON_CAMPUS_METRES = 1500

interface StopView {
  place: Place
  arrives: number
  walkMinutes: number
  waitMinutes: number
  stayMinutes: number
  window: TimeWindow | null
}

interface PlanView {
  stops: StopView[]
  leftOut: { place: Place; reason: StrKey }[]
  minutes: number
  metres: number
  finishes: number
  optimal: boolean
  /** Whether any stay in the plan came from real visits rather than the hand-set figures. */
  learned: boolean
}

/** A walk that has been started: frozen, so the clock moving on cannot reshuffle it. */
interface ActiveWalk {
  plan: PlanView
  /** Index of the next stop to walk to. */
  next: number
  stepFree: boolean
}

type LocationState = 'unknown' | 'denied' | 'granted'

/**
 * Plan My Visit.
 *
 * The visitor picks how long they have, what they enjoy, where they start and
 * whether to avoid stairs; the plan below updates as they choose, with no
 * "calculate" step, because the solver takes milliseconds. Every input it
 * needs is already cached on the phone — places, opening hours, the campus
 * paths — so a plan can be made with no connection. The method is described
 * in lib/visit-planner.ts.
 *
 * Starting the walk freezes the plan and hands each stop to the navigation
 * screen in turn; coming back here offers the next one.
 */
export default function PlanScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const { places, loading } = usePlaces()
  const { byId: factsById } = useBuildingFacts()
  const { points: helpPoints } = useHelpPoints()
  const { graph } = useCampusGraph()
  const learning = useLearning()
  const paceRecord = usePaceRecord()
  const pace = paceOf(paceRecord)

  const [budget, setBudget] = useState(60)
  const [interests, setInterests] = useState<Set<Interest>>(() => new Set(DEFAULT_INTERESTS))
  const [stepFree, setStepFree] = useState(false)
  const [startKey, setStartKey] = useState<string | null>(null)
  const [here, setHere] = useState<LatLng | null>(null)
  const [locationState, setLocationState] = useState<LocationState>('unknown')
  const [now, setNow] = useState<Date | null>(null)
  const [walk, setWalk] = useState<ActiveWalk | null>(null)

  // The clock, read in an effect rather than during render, and moved on each
  // minute so opening hours stay right while the screen is open.
  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 60_000)
    return () => clearInterval(timer)
  }, [])

  // Only asks where the visitor is if they have already allowed it; the
  // "Where I am" choice asks for permission when it is tapped.
  useEffect(() => {
    let cancelled = false
    Location.getForegroundPermissionsAsync()
      .then(({ granted, canAskAgain }) => {
        if (cancelled) return
        setLocationState(granted ? 'granted' : canAskAgain ? 'unknown' : 'denied')
        return granted ? Location.getCurrentPositionAsync({}) : null
      })
      .then((position) => {
        if (!cancelled && position) setHere(position.coords)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  async function startFromHere() {
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync()
      setLocationState(granted ? 'granted' : 'denied')
      if (!granted) return
      const position = await Location.getCurrentPositionAsync({})
      setHere(position.coords)
      setStartKey('here')
    } catch {
      setLocationState('denied')
    }
  }

  const centre = useMemo<LatLng>(
    () => ({ latitude: env.campus.lat, longitude: env.campus.lng }),
    [],
  )
  const hereOnCampus = here !== null && distanceMetres(here, centre) <= ON_CAMPUS_METRES

  const starts = useMemo(() => {
    const options: { key: string; label: string; point: LatLng }[] = []
    if (here && hereOnCampus) options.push({ key: 'here', label: tr('planStartHere'), point: here })
    for (const point of helpPoints) {
      if (point.kind !== 'gate' || point.latitude === null || point.longitude === null) continue
      options.push({
        key: point.id,
        label: localised(point.name, point.nameHi) ?? point.name,
        point: { latitude: point.latitude, longitude: point.longitude },
      })
    }
    options.push({ key: 'centre', label: tr('planStartCentre'), point: centre })
    return options
  }, [here, hereOnCampus, helpPoints, centre, tr, localised])

  // The visitor's choice if it is still on offer; otherwise the first option,
  // which is where they are when on campus, else the first gate, else the centre.
  const start = starts.find((option) => option.key === startKey) ?? starts[0]

  const preview = useMemo<PlanView | null>(() => {
    if (!now || interests.size === 0 || places.length === 0) return null

    const today = weekdayKey(now)
    const startMinutes = now.getHours() * 60 + now.getMinutes()
    const closedToday: Place[] = []
    const chosen: { place: Place; candidate: PlanCandidate }[] = []
    let learned = false

    for (const place of places) {
      if (!interests.has(interestOf(place))) continue
      const window = place.kind === 'building' ? windowFor(factsById.get(place.id), today) : null
      if (window === 'closed') {
        closedToday.push(place)
        continue
      }
      // The hand-set stay and worth, moved towards what visitors actually do
      // (lib/learning.ts): the typical real stay, shrunk towards the prior
      // when few stays stand behind it, and a small bonus for places people
      // really go to.
      const stats = learning.stats.get(place.id)
      const prior = visitMinutesOf(place)
      const stay = learnedStayMinutes(prior, stats)
      if (stay !== prior) learned = true
      chosen.push({
        place,
        candidate: {
          score: valueOf(place) - prior + stay + popularityBonus(stats, learning.busiest),
          visitMinutes: stay,
          window,
        },
      })
    }

    const targets = chosen.map(({ place }) => ({
      latitude: place.latitude,
      longitude: place.longitude,
    }))
    const metres = walkingMetresMatrix(graph, [start.point, ...targets], targets, {
      requireAccessible: stepFree,
    })
    // At the visitor's own pace, once guided walks have taught it.
    const metresPerMinute = pace * 60
    const minutes = metres.map((row) => row.map((value) => value / metresPerMinute))
    const problem = {
      candidates: chosen.map(({ candidate }) => candidate),
      startMinutes,
      budgetMinutes: budget,
      fromStart: minutes[0],
      between: minutes.slice(1),
    }
    const plan = planVisit(problem)

    let walked = 0
    let previous = -1
    for (const stop of plan.stops) {
      walked += previous === -1 ? metres[0][stop.index] : metres[1 + previous][stop.index]
      previous = stop.index
    }

    const inPlan = new Set(plan.stops.map((stop) => stop.index))
    const leftOut = [
      ...closedToday.map((place) => ({ place, reason: 'planReasonClosedToday' as StrKey })),
      ...chosen.flatMap(({ place, candidate }, index) =>
        inPlan.has(index)
          ? []
          : [
              {
                place,
                reason: (whyLeftOut(candidate, startMinutes + minutes[0][index], startMinutes, budget) ===
                'hours'
                  ? 'planReasonHours'
                  : 'planReasonTime') as StrKey,
              },
            ],
      ),
    ]

    return {
      stops: plan.stops.map((stop) => ({
        place: chosen[stop.index].place,
        arrives: stop.arrives,
        walkMinutes: stop.walkMinutes,
        waitMinutes: stop.waitMinutes,
        stayMinutes: chosen[stop.index].candidate.visitMinutes,
        window: chosen[stop.index].candidate.window,
      })),
      leftOut,
      minutes: plan.finishes - startMinutes,
      metres: walked,
      finishes: plan.finishes,
      optimal: plan.optimal,
      learned,
    }
  }, [now, interests, places, factsById, graph, start.point, stepFree, budget, learning, pace])

  const shown = walk?.plan ?? preview

  function walkTo(stop: StopView, accessible: boolean) {
    router.push({
      pathname: '/navigate',
      params: {
        lat: String(stop.place.latitude),
        lng: String(stop.place.longitude),
        name: localised(stop.place.name, stop.place.nameHi) ?? stop.place.name,
        accessible: accessible ? '1' : '0',
        id: stop.place.id,
        kind: stop.place.kind,
      },
    })
  }

  function startWalk() {
    if (!preview || preview.stops.length === 0) return
    setWalk({ plan: preview, next: 1, stepFree })
    walkTo(preview.stops[0], stepFree)
  }

  function continueWalk() {
    if (!walk || walk.next >= walk.plan.stops.length) return
    walkTo(walk.plan.stops[walk.next], walk.stepFree)
    setWalk({ ...walk, next: walk.next + 1 })
  }

  function toggleInterest(interest: Interest) {
    setInterests((current) => {
      const next = new Set(current)
      if (next.has(interest)) next.delete(interest)
      else next.add(interest)
      return next
    })
  }

  function openPlace(place: Place) {
    if (!place.slug) return
    router.push({
      pathname: place.kind === 'spot' ? '/spot/[slug]' : '/building/[slug]',
      params: { slug: place.slug },
    })
  }

  const finished = walk !== null && walk.next >= walk.plan.stops.length

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: tr('planTitle') }} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!walk && (
          <>
            <Text style={styles.intro}>{tr('planIntro')}</Text>

            <Text style={styles.label}>{tr('planTimeLabel')}</Text>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {BUDGETS.map((option) => (
                <ChoiceChip
                  key={option.minutes}
                  label={tr(option.label)}
                  selected={budget === option.minutes}
                  onPress={() => setBudget(option.minutes)}
                />
              ))}
            </View>

            <Text style={styles.label}>{tr('planInterestsLabel')}</Text>
            <View style={styles.chips}>
              {INTERESTS.map((interest) => (
                <ChoiceChip
                  key={interest}
                  multiple
                  label={tr(INTEREST_LABEL[interest])}
                  selected={interests.has(interest)}
                  onPress={() => toggleInterest(interest)}
                />
              ))}
            </View>

            <Text style={styles.label}>{tr('planStartLabel')}</Text>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {/* Offered before permission is given, so tapping it can ask. */}
              {!here && locationState !== 'denied' && (
                <ChoiceChip
                  label={tr('planStartHere')}
                  selected={false}
                  onPress={() => void startFromHere()}
                />
              )}
              {starts.map((option) => (
                <ChoiceChip
                  key={option.key}
                  label={option.label}
                  selected={start.key === option.key}
                  onPress={() => setStartKey(option.key)}
                />
              ))}
            </View>

            <View style={styles.switchRow}>
              <Accessibility size={20} color={t.colors.accent} strokeWidth={1.7} />
              <View style={styles.switchCopy}>
                <Text style={styles.switchTitle}>{tr('stepFreeRoute')}</Text>
                <Text style={styles.switchBody}>{tr('planStepFreeBody')}</Text>
              </View>
              <Switch
                value={stepFree}
                onValueChange={setStepFree}
                trackColor={{ false: t.colors.sunken, true: t.colors.brand }}
                thumbColor={t.colors.surface}
                accessibilityLabel={tr('stepFreeRoute')}
              />
            </View>
          </>
        )}

        {interests.size === 0 && !walk ? (
          <Text style={styles.notice}>{tr('planNoInterest')}</Text>
        ) : !shown ? (
          <Text style={styles.notice}>{loading ? tr('loading') : ''}</Text>
        ) : shown.stops.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{tr('planEmptyTitle')}</Text>
            <Text style={styles.emptyBody}>{tr('planEmptyBody')}</Text>
          </View>
        ) : (
          <>
            <View style={styles.summary}>
              <Sparkles size={18} color={t.colors.accent} strokeWidth={1.7} />
              <View style={styles.summaryCopy}>
                <Text style={styles.summaryTitle}>
                  {shown.stops.length === 1
                    ? tr('planSummaryOne', {
                        minutes: Math.round(shown.minutes),
                        distance: formatDistance(shown.metres),
                      })
                    : tr('planSummary', {
                        count: shown.stops.length,
                        minutes: Math.round(shown.minutes),
                        distance: formatDistance(shown.metres),
                      })}
                </Text>
                <Text style={styles.summaryBody}>
                  {tr('planFinishes', { time: formatClock(shown.finishes) })} ·{' '}
                  {tr(shown.optimal ? 'planOptimal' : 'planGood')}
                </Text>
                {shown.learned && <Text style={styles.summaryBody}>{tr('planLearned')}</Text>}
                {paceRecord.seconds >= 60 && (
                  <Text style={styles.summaryBody}>
                    {tr('planPace', { speed: (pace * 3.6).toFixed(1) })}
                  </Text>
                )}
              </View>
            </View>

            <View>
              {shown.stops.map((stop, index) => {
                // Before starting, nothing is visited. Once walking, every stop
                // before the one being walked to is done.
                const done = walk !== null && index < walk.next - 1
                const current = walk !== null && index === walk.next - 1
                const last = index === shown.stops.length - 1
                return (
                  <Pressable
                    key={stop.place.id}
                    onPress={() => openPlace(stop.place)}
                    disabled={!stop.place.slug}
                    accessibilityRole={stop.place.slug ? 'button' : undefined}
                    style={styles.stop}
                  >
                    <View style={styles.rail}>
                      <View
                        style={[
                          styles.marker,
                          done && styles.markerDone,
                          current && styles.markerCurrent,
                        ]}
                      >
                        {done ? (
                          <Check size={14} color={t.colors.onBrand} strokeWidth={2.4} />
                        ) : (
                          <Text style={[styles.markerText, current && styles.markerTextCurrent]}>
                            {index + 1}
                          </Text>
                        )}
                      </View>
                      {!last && <View style={styles.line} />}
                    </View>
                    <View style={[styles.stopCopy, done && styles.stopDone]}>
                      <Text style={styles.stopTime}>
                        {tr('planArrive', { time: formatClock(stop.arrives) })}
                      </Text>
                      <Text style={styles.stopName} numberOfLines={2}>
                        {localised(stop.place.name, stop.place.nameHi) ?? stop.place.name}
                      </Text>
                      <View style={styles.stopMetaRow}>
                        <Footprints size={13} color={t.colors.textMuted} />
                        <Text style={styles.stopMeta}>
                          {tr('planStopMeta', {
                            walk: Math.max(1, Math.round(stop.walkMinutes)),
                            stay: stop.stayMinutes,
                          })}
                        </Text>
                      </View>
                      {stop.waitMinutes >= 1 && stop.window && (
                        <View style={styles.stopMetaRow}>
                          <Clock size={13} color={t.colors.warning} />
                          <Text style={[styles.stopMeta, { color: t.colors.warning }]}>
                            {tr('planStopWait', {
                              time: formatClock(stop.window.opens),
                              minutes: Math.round(stop.waitMinutes),
                            })}
                          </Text>
                        </View>
                      )}
                      {stop.window && stop.waitMinutes < 1 && (
                        <View style={styles.stopMetaRow}>
                          <Clock size={13} color={t.colors.textSubtle} />
                          <Text style={styles.stopMetaSubtle}>
                            {tr('planStopCloses', { time: formatClock(stop.window.closes) })}
                          </Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                )
              })}
            </View>

            {!walk && shown.leftOut.length > 0 && (
              <View style={styles.leftOut}>
                <Text style={styles.label}>{tr('planLeftOutTitle')}</Text>
                {shown.leftOut.map(({ place, reason }) => (
                  <View key={place.id} style={styles.leftOutRow}>
                    <Text style={styles.leftOutName} numberOfLines={1}>
                      {localised(place.name, place.nameHi) ?? place.name}
                    </Text>
                    <Text style={styles.leftOutReason}>{tr(reason)}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {shown && shown.stops.length > 0 && (
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          {walk && !finished && (
            <Text style={styles.footerNote}>
              {tr('planNextStop', { n: walk.next + 1, total: walk.plan.stops.length })}
            </Text>
          )}
          {finished && <Text style={styles.footerNote}>{tr('planFinished')}</Text>}
          {!walk ? (
            <Button label={tr('planStart')} onPress={startWalk} fullWidth />
          ) : !finished ? (
            <Button
              label={tr('planWalkTo', {
                name:
                  localised(
                    walk.plan.stops[walk.next].place.name,
                    walk.plan.stops[walk.next].place.nameHi,
                  ) ?? walk.plan.stops[walk.next].place.name,
              })}
              onPress={continueWalk}
              fullWidth
            />
          ) : null}
          {walk && (
            <Pressable
              onPress={() => setWalk(null)}
              accessibilityRole="button"
              style={styles.endWalk}
            >
              <Text style={styles.endWalkText}>{tr('planEnd')}</Text>
            </Pressable>
          )}
        </SafeAreaView>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    content: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 32 },
    intro: { ...text.small, color: t.colors.textMuted, marginBottom: 6 },
    label: { ...text.overline, color: t.colors.accent, marginTop: 20, marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginTop: 22,
      padding: 14,
      borderRadius: 16,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    switchCopy: { flex: 1 },
    switchTitle: { ...text.bodyMd, color: t.colors.text },
    switchBody: { ...text.caption, color: t.colors.textMuted, marginTop: 2 },
    notice: { ...text.small, color: t.colors.textMuted, marginTop: 24 },
    empty: {
      marginTop: 24,
      padding: 18,
      borderRadius: 16,
      backgroundColor: t.colors.surfaceAlt,
    },
    emptyTitle: { ...text.h3, color: t.colors.text },
    emptyBody: { ...text.small, color: t.colors.textMuted, marginTop: 6 },
    summary: {
      flexDirection: 'row',
      gap: 12,
      marginTop: 26,
      marginBottom: 18,
      padding: 16,
      borderRadius: 16,
      backgroundColor: t.colors.brandSoft,
    },
    summaryCopy: { flex: 1 },
    summaryTitle: { ...text.bodyMd, color: t.colors.text },
    summaryBody: { ...text.caption, color: t.colors.textMuted, marginTop: 3 },
    stop: { flexDirection: 'row', gap: 14 },
    rail: { alignItems: 'center', width: 30 },
    marker: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1.5,
      borderColor: t.colors.brand,
    },
    markerCurrent: { backgroundColor: t.colors.accentSoft, borderColor: t.colors.accent },
    markerDone: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
    markerText: { ...text.label, color: t.colors.brand },
    markerTextCurrent: { color: t.colors.accent },
    line: { flex: 1, width: 2, backgroundColor: t.colors.border, marginVertical: 4 },
    stopCopy: { flex: 1, paddingBottom: 22 },
    stopDone: { opacity: 0.55 },
    stopTime: { ...text.overline, color: t.colors.textMuted, marginTop: 7 },
    stopName: { ...text.h3, color: t.colors.text, marginTop: 4 },
    stopMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
    stopMeta: { ...text.caption, color: t.colors.textMuted },
    stopMetaSubtle: { ...text.caption, color: t.colors.textSubtle },
    leftOut: { marginTop: 6 },
    leftOutRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.colors.border,
    },
    leftOutName: { ...text.small, color: t.colors.text, flex: 1 },
    leftOutReason: { ...text.caption, color: t.colors.textSubtle },
    footer: {
      paddingHorizontal: 22,
      paddingTop: 12,
      paddingBottom: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.border,
      backgroundColor: t.colors.bg,
      gap: 8,
    },
    footerNote: { ...text.caption, color: t.colors.textMuted, textAlign: 'center' },
    endWalk: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
    endWalkText: { ...text.smallMd, color: t.colors.accent },
  })
