import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import * as Location from 'expo-location'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { distanceMetres } from './geo'
import { channelName, newGroupCode, normaliseCode, type MeetingCandidate, type Member } from './group'
import {
  GROUP_HOURS,
  readStoredGroup,
  writeLastName,
  writeStoredGroup,
  type StoredGroup,
} from './group-store'
import {
  backgroundSharingAvailable,
  startBackgroundSharing,
  stopBackgroundSharing,
  type BackgroundResult,
} from './group-background'
import { randomUuid } from './visit'

/**
 * Group mode's live side: this phone's place in a group, everyone else's
 * positions, and the meeting point when someone calls a regroup.
 *
 * Positions travel over the group's Supabase Realtime channel and are never
 * written to the database. Presence carries each member's latest position, so
 * someone joining late sees everyone at once; broadcasts carry positions
 * sent with the screen off (see group-background.ts), a "meet here" call, and
 * a goodbye when someone leaves. A group ends by itself GROUP_HOURS after it
 * was joined.
 *
 * Mounted once at the root, so a group keeps working while the visitor moves
 * between screens.
 */

export interface Meeting {
  place: MeetingCandidate
  longestMetres: number
  /** Who called it. */
  by: string
  at: number
}

export type GroupStatus = 'idle' | 'connecting' | 'live' | 'offline'

interface GroupContextValue {
  group: StoredGroup | null
  me: Member | null
  /** Everyone else, as last heard from. */
  others: Member[]
  status: GroupStatus
  meeting: Meeting | null
  backgroundAvailable: boolean
  start: (name: string, stepFree: boolean) => Promise<void>
  /** Joins by code; false when the code is not a valid one. */
  join: (code: string, name: string, stepFree: boolean) => Promise<boolean>
  leave: () => Promise<void>
  callMeeting: (place: MeetingCandidate, longestMetres: number) => void
  dismissMeeting: () => void
  setBackground: (
    on: boolean,
    notification: { title: string; body: string },
  ) => Promise<BackgroundResult | 'stopped'>
}

const GroupContext = createContext<GroupContextValue | null>(null)

/** Positions are sent when the phone has moved this far… */
const SEND_METRES = 8
/** …or this long has passed, so everyone knows the phone is still there. */
const SEND_MS = 30_000
const NAME_LIMIT = 24

function cleanName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, NAME_LIMIT) : ''
}

/** A member from a presence or broadcast payload, or null if it is not one. */
function memberFrom(payload: unknown): Member | null {
  if (typeof payload !== 'object' || payload === null) return null
  const data = payload as Record<string, unknown>
  const { id, latitude, longitude, at } = data
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) return null
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return {
    id,
    name: cleanName(data.name) || '—',
    latitude,
    longitude,
    accuracy: typeof data.accuracy === 'number' && Number.isFinite(data.accuracy) ? data.accuracy : null,
    stepFree: data.stepFree === true,
    at: typeof at === 'number' && Number.isFinite(at) ? Math.min(at, Date.now()) : Date.now(),
  }
}

function meetingFrom(payload: unknown): Meeting | null {
  if (typeof payload !== 'object' || payload === null) return null
  const data = payload as Record<string, unknown>
  const place = data.place as Record<string, unknown> | undefined
  if (!place || typeof place !== 'object') return null
  const { id, name, latitude, longitude } = place
  if (typeof id !== 'string' || typeof name !== 'string') return null
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  return {
    place: { id, name: name.slice(0, 80), latitude, longitude },
    longestMetres: typeof data.longestMetres === 'number' ? data.longestMetres : 0,
    by: cleanName(data.by),
    at: Date.now(),
  }
}

export function GroupProvider({ children }: { children: ReactNode }) {
  const [group, setGroup] = useState<StoredGroup | null>(null)
  const [me, setMe] = useState<Member | null>(null)
  const [members, setMembers] = useState<Map<string, Member>>(new Map())
  const [status, setStatus] = useState<GroupStatus>('idle')
  const [meeting, setMeeting] = useState<Meeting | null>(null)

  const channelRef = useRef<RealtimeChannel | null>(null)
  const meRef = useRef<Member | null>(null)
  const lastSentRef = useRef<{ latitude: number; longitude: number; at: number } | null>(null)

  // The channel and the location watch follow the group's identity only.
  // Switching background sharing changes the stored group, and must not tear
  // down and rejoin the channel to do it.
  const groupRef = useRef(group)
  groupRef.current = group
  const code = group?.code ?? null
  const memberId = group?.memberId ?? null
  const expiresAt = group?.expiresAt ?? null

  // A group survives the app being closed and reopened, until it expires.
  useEffect(() => {
    let cancelled = false
    readStoredGroup()
      .then((stored) => {
        if (!cancelled && stored) setGroup(stored)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const merge = useCallback((incoming: Member[]) => {
    // This phone's own screen-off task broadcasts over HTTP, which reaches
    // this socket too, and can do so before the first position here has set
    // meRef: known by the group's member id, it is never listed as someone
    // else — who would then look left behind the moment this phone moved on.
    const own = groupRef.current?.memberId
    setMembers((current) => {
      let changed = false
      const next = new Map(current)
      for (const member of incoming) {
        if (member.id === own || member.id === meRef.current?.id) continue
        const known = next.get(member.id)
        if (!known || known.at <= member.at) {
          next.set(member.id, member)
          changed = true
        }
      }
      return changed ? next : current
    })
  }, [])

  const send = useCallback((force: boolean) => {
    const channel = channelRef.current
    const self = meRef.current
    if (!channel || !self) return
    const last = lastSentRef.current
    const moved = last ? distanceMetres(last, self) : Infinity
    if (!force && last && moved < SEND_METRES && Date.now() - last.at < SEND_MS) return
    lastSentRef.current = { latitude: self.latitude, longitude: self.longitude, at: Date.now() }
    channel.track({ ...self }).catch(() => undefined)
  }, [])

  // The channel, while in a group.
  useEffect(() => {
    if (!code || !memberId) return
    setStatus('connecting')
    const channel = supabase.channel(channelName(code), {
      config: { presence: { key: memberId }, broadcast: { self: false } },
    })
    channelRef.current = channel

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState()
        const heard: Member[] = []
        for (const [key, metas] of Object.entries(state)) {
          if (key === memberId || !Array.isArray(metas) || metas.length === 0) continue
          const member = memberFrom(metas[metas.length - 1])
          if (member) heard.push(member)
        }
        merge(heard)
      })
      .on('broadcast', { event: 'position' }, ({ payload }) => {
        const member = memberFrom(payload)
        if (member) merge([member])
      })
      .on('broadcast', { event: 'meet' }, ({ payload }) => {
        const called = meetingFrom(payload)
        if (called) setMeeting(called)
      })
      .on('broadcast', { event: 'leave' }, ({ payload }) => {
        const id = (payload as { id?: unknown } | null)?.id
        if (typeof id !== 'string') return
        setMembers((current) => {
          if (!current.has(id)) return current
          const next = new Map(current)
          next.delete(id)
          return next
        })
      })
      .subscribe((state) => {
        if (state === 'SUBSCRIBED') {
          setStatus('live')
          // After a reconnect the channel is joined afresh: announce again.
          send(true)
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
          setStatus('offline')
        }
      })

    return () => {
      channelRef.current = null
      lastSentRef.current = null
      supabase.removeChannel(channel).catch(() => undefined)
      setStatus('idle')
    }
  }, [code, memberId, merge, send])

  // This phone's own position, while in a group and with permission.
  useEffect(() => {
    if (!code || !memberId) return
    let subscription: Location.LocationSubscription | null = null
    let cancelled = false
    Location.getForegroundPermissionsAsync()
      .then(async ({ granted }) => {
        if (!granted || cancelled) return
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 5, timeInterval: 5000 },
          (position) => {
            const current = groupRef.current
            if (!current) return
            const self: Member = {
              id: current.memberId,
              name: current.name,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy ?? null,
              stepFree: current.stepFree,
              at: Date.now(),
            }
            meRef.current = self
            setMe(self)
            send(false)
          },
        )
        if (cancelled) subscription.remove()
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      subscription?.remove()
    }
  }, [code, memberId, send])

  const leave = useCallback(async () => {
    const channel = channelRef.current
    const self = meRef.current
    if (channel && self) {
      await channel
        .send({ type: 'broadcast', event: 'leave', payload: { id: self.id } })
        .catch(() => undefined)
      await channel.untrack().catch(() => undefined)
    }
    await stopBackgroundSharing()
    await writeStoredGroup(null)
    meRef.current = null
    setMe(null)
    setMembers(new Map())
    setMeeting(null)
    setGroup(null)
  }, [])

  // The group ends by itself.
  useEffect(() => {
    if (expiresAt === null) return
    const timer = setTimeout(() => void leave(), Math.max(0, expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [expiresAt, leave])

  const begin = useCallback(async (code: string, name: string, stepFree: boolean) => {
    const now = Date.now()
    const next: StoredGroup = {
      code,
      memberId: randomUuid(),
      name: cleanName(name),
      stepFree,
      startedAt: now,
      expiresAt: now + GROUP_HOURS * 60 * 60 * 1000,
      background: false,
    }
    await writeStoredGroup(next)
    await writeLastName(next.name)
    setMembers(new Map())
    setMeeting(null)
    setGroup(next)
  }, [])

  const start = useCallback(
    async (name: string, stepFree: boolean) => {
      await begin(newGroupCode(), name, stepFree)
    },
    [begin],
  )

  const join = useCallback(
    async (input: string, name: string, stepFree: boolean) => {
      const code = normaliseCode(input)
      if (!code) return false
      await begin(code, name, stepFree)
      return true
    },
    [begin],
  )

  const callMeeting = useCallback((place: MeetingCandidate, longestMetres: number) => {
    const self = meRef.current
    const called: Meeting = { place, longestMetres, by: self?.name ?? '', at: Date.now() }
    setMeeting(called)
    channelRef.current
      ?.send({ type: 'broadcast', event: 'meet', payload: { place, longestMetres, by: called.by } })
      .catch(() => undefined)
  }, [])

  const dismissMeeting = useCallback(() => setMeeting(null), [])

  const setBackground = useCallback(
    async (on: boolean, notification: { title: string; body: string }) => {
      if (!group) return 'unavailable' as const
      if (!on) {
        await stopBackgroundSharing()
        const next = { ...group, background: false }
        await writeStoredGroup(next)
        setGroup(next)
        return 'stopped' as const
      }
      // Stored first: the background task reads the group from storage.
      const next = { ...group, background: true }
      await writeStoredGroup(next)
      const result = await startBackgroundSharing(notification)
      if (result !== 'started') {
        await writeStoredGroup(group)
        return result
      }
      setGroup(next)
      return result
    },
    [group],
  )

  const value = useMemo<GroupContextValue>(
    () => ({
      group,
      me,
      others: [...members.values()],
      status,
      meeting,
      backgroundAvailable: backgroundSharingAvailable(),
      start,
      join,
      leave,
      callMeeting,
      dismissMeeting,
      setBackground,
    }),
    [group, me, members, status, meeting, start, join, leave, callMeeting, dismissMeeting, setBackground],
  )

  return <GroupContext.Provider value={value}>{children}</GroupContext.Provider>
}

export function useGroup(): GroupContextValue {
  const value = useContext(GroupContext)
  if (!value) throw new Error('useGroup must be used inside GroupProvider')
  return value
}
