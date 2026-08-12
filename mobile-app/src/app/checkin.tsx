import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { CircleCheck, MapPin, TriangleAlert } from 'lucide-react-native'
import { recordCheckin, type CheckinResult } from '@/lib/checkin'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

type State =
  | { status: 'working' }
  | { status: 'done'; result: CheckinResult }
  | { status: 'failed'; message: string }

/**
 * Reached by scanning the gate board. Records an anonymous arrival, then gets
 * out of the way — a visitor standing at the gate wants the map, not a form.
 */
export default function CheckinScreen() {
  const router = useRouter()
  const [state, setState] = useState<State>({ status: 'working' })

  useEffect(() => {
    let cancelled = false

    recordCheckin()
      .then((result) => {
        if (!cancelled) setState({ status: 'done', result })
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setState({
          status: 'failed',
          message:
            caught instanceof Error ? caught.message : 'Could not reach the campus service.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <>
      <Stack.Screen options={{ title: 'Welcome' }} />

      <View style={styles.screen}>
        <View style={styles.card}>
          {state.status === 'working' && (
            <>
              <ActivityIndicator color={colors.indigo} />
              <Text style={styles.title}>Checking you in…</Text>
            </>
          )}

          {state.status === 'done' && (
            <>
              <View style={styles.icon}>
                <CircleCheck size={30} color={colors.teal} />
              </View>
              <Text style={styles.title}>
                {state.result === 'recorded'
                  ? 'Welcome to Dev Sanskriti Vishwavidyalaya'
                  : 'You are already checked in'}
              </Text>
              <Text style={styles.body}>
                {state.result === 'recorded'
                  ? 'Your visit has been counted anonymously — no name, no phone number, nothing that identifies you.'
                  : 'We counted your arrival a short while ago, so this scan was not counted again.'}
              </Text>
            </>
          )}

          {state.status === 'failed' && (
            <>
              <View style={[styles.icon, { backgroundColor: '#B23B2E1A' }]}>
                <TriangleAlert size={28} color={colors.clay} />
              </View>
              <Text style={styles.title}>Could not check you in</Text>
              <Text style={styles.body}>
                {state.message} You can still use the map and audio guides.
              </Text>
            </>
          )}

          <Pressable style={styles.button} onPress={() => router.replace('/')}>
            <MapPin size={16} color={colors.white} />
            <Text style={styles.buttonText}>Explore the campus</Text>
          </Pressable>
        </View>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.paper,
  },
  card: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...shadow.soft,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: '#0F7A5F1A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 19,
    lineHeight: 26,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    alignSelf: 'stretch',
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
    marginTop: spacing.xl,
  },
  buttonText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.white,
  },
})
