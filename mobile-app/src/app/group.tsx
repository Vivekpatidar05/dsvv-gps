import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import * as Haptics from 'expo-haptics'
import * as Location from 'expo-location'
import {
  Accessibility,
  MapPinned,
  QrCode as QrIcon,
  ScanLine,
  Share2,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { useGroup } from '@/lib/group-session'
import {
  chooseMeetingPoint,
  formatCode,
  groupLink,
  isStale,
  normaliseCode,
  separatedFrom,
  visibleMembers,
  type MeetingCandidate,
} from '@/lib/group'
import { readLastName } from '@/lib/group-store'
import { bearingDegrees, distanceMetres, formatDistance } from '@/lib/geo'
import { compassKey, useI18n, useLocalised } from '@/lib/i18n'
import { usePlaces } from '@/hooks/usePlaces'
import { useHelpPoints } from '@/hooks/useVisitData'
import { useCampusGraph } from '@/hooks/useCampusGraph'
import { usePace } from '@/lib/pace-store'
import { formatClock } from '@/lib/visit-planner'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { Button } from '@/components/ui/Button'
import { QrCode } from '@/components/ui/QrCode'

/** How often the screen re-reads the clock, for "last seen" and staleness. */
const TICK_MS = 15_000

function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  return letters || '•'
}

function clockOf(ms: number): string {
  const date = new Date(ms)
  return formatClock(date.getHours() * 60 + date.getMinutes())
}

/**
 * Group mode: see a family or yatra group on the map, and meet up in the
 * fairest place — see lib/group.ts and lib/group-session.tsx.
 */
export default function GroupScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const params = useLocalSearchParams<{ code?: string }>()
  const group = useGroup()
  const { places } = usePlaces()
  const { points: helpPoints } = useHelpPoints()
  const { graph } = useCampusGraph()
  const pace = usePace()

  const [name, setName] = useState('')
  const [stepFree, setStepFree] = useState(false)
  const [code, setCode] = useState(params.code ? (normaliseCode(params.code) ?? params.code) : '')
  const [problem, setProblem] = useState<string | null>(null)
  const [locationNote, setLocationNote] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [backgroundNote, setBackgroundNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // The clock, read in effects rather than during render.
  const [now, setNow] = useState(0)
  const [apart, setApart] = useState<Set<string>>(new Set())
  const cameraRef = useRef<Mapbox.Camera>(null)

  useEffect(() => {
    let cancelled = false
    readLastName()
      .then((stored) => {
        if (!cancelled && stored) setName((current) => current || stored)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])

  const others = useMemo(() => visibleMembers(group.others, now), [group.others, now])

  // Separation, with one buzz when someone newly drifts away.
  const apartRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    const me = group.me
    if (!me) return
    const previous = apartRef.current
    const next = separatedFrom(me, others, previous)
    if ([...next].some((id) => !previous.has(id))) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined)
    }
    apartRef.current = next
    setApart(next)
  }, [group.me, others])

  const candidates = useMemo<MeetingCandidate[]>(() => {
    const named: MeetingCandidate[] = places.map((place) => ({
      id: place.id,
      name: localised(place.name, place.nameHi) ?? place.name,
      latitude: place.latitude,
      longitude: place.longitude,
    }))
    for (const point of helpPoints) {
      if (point.latitude === null || point.longitude === null) continue
      if (point.kind !== 'gate' && point.kind !== 'help_desk') continue
      named.push({
        id: point.id,
        name: localised(point.name, point.nameHi) ?? point.name,
        latitude: point.latitude,
        longitude: point.longitude,
      })
    }
    return named
  }, [places, helpPoints, localised])

  async function ensureLocation(): Promise<void> {
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync()
      setLocationNote(!granted)
    } catch {
      setLocationNote(true)
    }
  }

  async function startGroup() {
    if (!name.trim()) {
      setProblem(tr('groupNeedName'))
      return
    }
    setProblem(null)
    setBusy(true)
    await ensureLocation()
    await group.start(name, stepFree)
    setBusy(false)
  }

  async function joinGroup() {
    if (!name.trim()) {
      setProblem(tr('groupNeedName'))
      return
    }
    if (!normaliseCode(code)) {
      setProblem(tr('groupBadCode'))
      return
    }
    setProblem(null)
    setBusy(true)
    await ensureLocation()
    const joined = await group.join(code, name, stepFree)
    if (!joined) setProblem(tr('groupBadCode'))
    setBusy(false)
  }

  function regroup() {
    const members = [...(group.me ? [group.me] : []), ...others.filter((member) => !isStale(member, now))]
    const meeting = chooseMeetingPoint(graph, members, candidates)
    if (!meeting) {
      setProblem(tr('groupNoMeetingPlace'))
      return
    }
    setProblem(null)
    group.callMeeting(meeting.place, meeting.longestMetres)
  }

  async function toggleBackground(on: boolean) {
    if (!group.group) return
    setBackgroundNote(null)
    const result = await group.setBackground(on, {
      title: tr('groupNotifyTitle'),
      body: tr('groupNotifyBody', { time: clockOf(group.group.expiresAt) }),
    })
    if (result === 'denied') setBackgroundNote(tr('groupBackgroundDenied'))
  }

  // Frame everyone on the map when the set of people changes.
  const everyone = useMemo(
    () => [...(group.me ? [group.me] : []), ...others],
    [group.me, others],
  )
  const frameKey = everyone.map((member) => member.id).join()
  useEffect(() => {
    if (everyone.length === 0) return
    const lngs = everyone.map((member) => member.longitude)
    const lats = everyone.map((member) => member.latitude)
    if (group.meeting) {
      lngs.push(group.meeting.place.longitude)
      lats.push(group.meeting.place.latitude)
    }
    const timer = setTimeout(() => {
      if (lngs.length === 1) {
        cameraRef.current?.setCamera({
          centerCoordinate: [lngs[0], lats[0]],
          zoomLevel: 17,
          animationDuration: 500,
        })
      } else {
        cameraRef.current?.fitBounds(
          [Math.max(...lngs), Math.max(...lats)],
          [Math.min(...lngs), Math.min(...lats)],
          [60, 50, 60, 50],
          600,
        )
      }
    }, 200)
    return () => clearTimeout(timer)
    // Refit when who is in the group changes, not on every step anyone takes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, group.meeting])

  // -------------------------------------------------------------- not in a group

  if (!group.group) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: tr('groupTitle') }} />
        <View style={styles.hero}>
          <Users size={26} color={t.colors.accent} strokeWidth={1.7} />
          <Text style={styles.intro}>{tr('groupIntro')}</Text>
        </View>

        <Text style={styles.label}>{tr('groupYourName')}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={tr('groupNamePlaceholder')}
          placeholderTextColor={t.colors.textSubtle}
          maxLength={24}
          style={styles.input}
          accessibilityLabel={tr('groupYourName')}
        />
        <View style={styles.switchRow}>
          <Accessibility size={18} color={t.colors.accent} />
          <Text style={styles.switchLabel}>{tr('groupNeedStepFree')}</Text>
          <Switch
            value={stepFree}
            onValueChange={setStepFree}
            trackColor={{ false: t.colors.sunken, true: t.colors.brand }}
            thumbColor={t.colors.surface}
            accessibilityLabel={tr('groupNeedStepFree')}
          />
        </View>

        {problem && (
          <View style={styles.problem} accessibilityLiveRegion="polite">
            <TriangleAlert size={15} color={t.colors.danger} />
            <Text style={styles.problemText}>{problem}</Text>
          </View>
        )}

        <Button label={tr('groupStart')} onPress={() => void startGroup()} loading={busy} fullWidth />

        <Text style={[styles.label, styles.gap]}>{tr('groupJoinTitle')}</Text>
        <View style={styles.joinRow}>
          <TextInput
            value={code}
            onChangeText={(value) => setCode(value.toUpperCase())}
            placeholder={tr('groupCodePlaceholder')}
            placeholderTextColor={t.colors.textSubtle}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={9}
            style={[styles.input, styles.codeInput]}
            accessibilityLabel={tr('groupCodePlaceholder')}
          />
          <Button label={tr('groupJoin')} variant="secondary" onPress={() => void joinGroup()} disabled={busy} />
        </View>
        <Button
          label={tr('groupScan')}
          variant="ghost"
          icon={<ScanLine size={16} color={t.colors.brand} />}
          onPress={() => router.push('/scan')}
        />
      </ScrollView>
    )
  }

  // ----------------------------------------------------------------- in a group

  const current = group.group
  const meeting = group.meeting

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: tr('groupTitle') }} />
      <View style={styles.mapFrame}>
        <Mapbox.MapView
          style={StyleSheet.absoluteFill}
          styleURL={t.mode === 'dark' ? Mapbox.StyleURL.Dark : Mapbox.StyleURL.Light}
          scaleBarEnabled={false}
          logoEnabled
          attributionEnabled
        >
          <Mapbox.Camera ref={cameraRef} />
          {everyone.map((member) => (
            <Mapbox.MarkerView
              key={member.id}
              id={`member-${member.id}`}
              coordinate={[member.longitude, member.latitude]}
              anchor={{ x: 0.5, y: 0.5 }}
              allowOverlap
            >
              <View
                style={[
                  styles.avatar,
                  member.id === current.memberId && styles.avatarMe,
                  isStale(member, now) && styles.avatarStale,
                ]}
                accessibilityLabel={member.id === current.memberId ? tr('groupYou') : member.name}
              >
                <Text style={styles.avatarText} numberOfLines={1}>
                  {member.id === current.memberId ? tr('groupYou') : initials(member.name)}
                </Text>
              </View>
            </Mapbox.MarkerView>
          ))}
          {meeting && (
            <Mapbox.MarkerView
              id="meeting"
              coordinate={[meeting.place.longitude, meeting.place.latitude]}
              anchor={{ x: 0.5, y: 1 }}
              allowOverlap
            >
              <View style={styles.meetingPin}>
                <MapPinned size={18} color={t.colors.onBrand} />
              </View>
            </Mapbox.MarkerView>
          )}
        </Mapbox.MapView>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {group.status !== 'live' && (
          <Text style={styles.status}>
            {group.status === 'offline' ? tr('groupOffline') : tr('groupConnecting')}
          </Text>
        )}

        {[...apart].map((id) => {
          const member = others.find((entry) => entry.id === id)
          if (!member || !group.me) return null
          return (
            <View key={id} style={styles.apart} accessibilityLiveRegion="polite">
              <TriangleAlert size={16} color={t.colors.warning} />
              <Text style={styles.apartText}>
                {tr('groupApart', {
                  name: member.name,
                  distance: formatDistance(distanceMetres(group.me, member)),
                })}
              </Text>
            </View>
          )
        })}

        {meeting && (
          <View style={styles.meetCard}>
            <View style={styles.meetHead}>
              <Text style={styles.meetTitle}>{tr('groupMeetAt', { place: meeting.place.name })}</Text>
              <Pressable
                onPress={group.dismissMeeting}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Dismiss"
              >
                <X size={18} color={t.colors.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.body}>
              {tr('groupMeetDetail', {
                minutes: Math.max(1, Math.round(meeting.longestMetres / pace / 60)),
              })}
              {meeting.by ? ` · ${tr('groupMeetBy', { name: meeting.by })}` : ''}
            </Text>
            <Button
              label={tr('groupTakeMeThere')}
              onPress={() =>
                router.push({
                  pathname: '/navigate',
                  params: {
                    name: meeting.place.name,
                    lat: String(meeting.place.latitude),
                    lng: String(meeting.place.longitude),
                    accessible: current.stepFree ? '1' : '0',
                  },
                })
              }
              fullWidth
              style={styles.spaced}
            />
          </View>
        )}

        <View style={styles.codeCard}>
          <Text style={styles.label}>{tr('groupCodeLabel')}</Text>
          <Text style={styles.code} accessibilityLabel={current.code.split('').join(' ')}>
            {formatCode(current.code)}
          </Text>
          <View style={styles.row}>
            <Button
              label={tr('groupShare')}
              variant="secondary"
              icon={<Share2 size={16} color={t.colors.text} />}
              onPress={() =>
                Share.share({
                  message: tr('groupShareMessage', { code: formatCode(current.code) }),
                }).catch(() => undefined)
              }
              style={styles.grow}
            />
            <Button
              label={showQr ? tr('groupHideQr') : tr('groupShowQr')}
              variant="secondary"
              icon={<QrIcon size={16} color={t.colors.text} />}
              onPress={() => setShowQr((shown) => !shown)}
              style={styles.grow}
            />
          </View>
          {showQr && (
            <View style={styles.qr}>
              <QrCode value={groupLink(current.code)} size={200} accessibilityLabel={tr('groupShowQr')} />
              <Text style={styles.body}>{tr('groupQrHint')}</Text>
            </View>
          )}
        </View>

        <Text style={styles.label}>{tr('groupMembersTitle')}</Text>
        {others.length === 0 ? (
          <Text style={styles.body}>{tr('groupAlone')}</Text>
        ) : (
          others.map((member) => {
            const stale = isStale(member, now)
            const away = group.me ? distanceMetres(group.me, member) : null
            const direction = group.me ? tr(compassKey(bearingDegrees(group.me, member))) : null
            return (
              <View key={member.id} style={styles.memberRow}>
                <View style={[styles.avatar, stale && styles.avatarStale]}>
                  <Text style={styles.avatarText}>{initials(member.name)}</Text>
                </View>
                <View style={styles.memberText}>
                  <Text style={styles.memberName}>
                    {member.name}
                    {member.stepFree ? ` · ${tr('groupStepFreeTag')}` : ''}
                  </Text>
                  <Text style={styles.body}>
                    {away !== null ? tr('groupAway', { distance: formatDistance(away) }) : ''}
                    {direction ? ` · ${direction}` : ''}
                    {stale
                      ? ` · ${tr('groupSeenAgo', { minutes: Math.round((now - member.at) / 60000) })}`
                      : ''}
                  </Text>
                </View>
              </View>
            )
          })
        )}

        {problem && (
          <View style={styles.problem}>
            <TriangleAlert size={15} color={t.colors.danger} />
            <Text style={styles.problemText}>{problem}</Text>
          </View>
        )}

        <Button label={tr('groupRegroup')} onPress={regroup} fullWidth />
        <Text style={styles.hint}>{tr('groupRegroupBody')}</Text>

        {locationNote && <Text style={styles.body}>{tr('groupNeedLocation')}</Text>}

        {group.backgroundAvailable && (
          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.switchLabel}>{tr('groupBackground')}</Text>
              <Text style={styles.body}>{tr('groupBackgroundBody')}</Text>
            </View>
            <Switch
              value={current.background}
              onValueChange={(on) => void toggleBackground(on)}
              trackColor={{ false: t.colors.sunken, true: t.colors.brand }}
              thumbColor={t.colors.surface}
              accessibilityLabel={tr('groupBackground')}
            />
          </View>
        )}
        {backgroundNote && <Text style={styles.body}>{backgroundNote}</Text>}

        <Text style={styles.hint}>{tr('groupEnds', { time: clockOf(current.expiresAt) })}</Text>
        <Button label={tr('groupLeave')} variant="danger" onPress={() => void group.leave()} fullWidth />
      </ScrollView>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    content: { padding: 20, paddingBottom: 40, gap: 12 },
    hero: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    intro: { ...text.small, color: t.colors.textMuted, flex: 1 },
    label: { ...text.overline, color: t.colors.accent },
    gap: { marginTop: 18 },
    input: {
      ...text.body,
      color: t.colors.text,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 14,
      paddingHorizontal: 14,
      minHeight: 48,
    },
    joinRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    codeInput: { flex: 1, letterSpacing: 2 },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 14,
      borderRadius: 14,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    switchCopy: { flex: 1 },
    switchLabel: { ...text.bodyMd, color: t.colors.text, flex: 1 },
    problem: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    problemText: { ...text.small, color: t.colors.danger, flex: 1 },
    mapFrame: { height: 260, backgroundColor: t.colors.sunken },
    status: { ...text.small, color: t.colors.warning },
    apart: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      borderRadius: 12,
      backgroundColor: t.colors.warningSoft,
    },
    apartText: { ...text.smallMd, color: t.colors.text, flex: 1 },
    meetCard: {
      padding: 14,
      borderRadius: 16,
      backgroundColor: t.colors.brandSoft,
      gap: 4,
    },
    meetHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    meetTitle: { ...text.h3, color: t.colors.text, flex: 1 },
    codeCard: {
      padding: 14,
      borderRadius: 16,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      gap: 8,
    },
    code: {
      fontFamily: text.h1.fontFamily,
      fontSize: 30,
      lineHeight: 40,
      letterSpacing: 3,
      color: t.colors.text,
      fontVariant: ['tabular-nums'],
    },
    row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    grow: { flexGrow: 1, flexBasis: 130 },
    spaced: { marginTop: 8 },
    qr: { alignItems: 'center', gap: 8, paddingTop: 6 },
    body: { ...text.small, color: t.colors.textMuted },
    hint: { ...text.caption, color: t.colors.textMuted, textAlign: 'center' },
    memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    memberText: { flex: 1 },
    memberName: { ...text.bodyMd, color: t.colors.text },
    avatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: t.colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: t.colors.onBrand,
    },
    avatarMe: { backgroundColor: t.colors.info },
    avatarStale: { opacity: 0.45 },
    avatarText: { fontFamily: text.label.fontFamily, fontSize: 12, color: t.colors.onBrand },
    meetingPin: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: t.colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: t.colors.onBrand,
    },
  })
