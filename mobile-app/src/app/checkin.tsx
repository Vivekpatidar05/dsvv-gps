import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { CircleCheck, MapPin, TriangleAlert } from 'lucide-react-native'
import { recordCheckin, type CheckinResult } from '@/lib/checkin'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

type State =
  | { status: 'working' }
  | { status: 'done'; result: CheckinResult }
  | { status: 'failed'; message: string }

/**
 * Reached by scanning the gate board. Records an anonymous arrival, then gets
 * out of the way — a visitor standing at the gate wants the map, not a form.
 */
export default function CheckinScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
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
              <ActivityIndicator color={t.colors.brand} />
              <Text style={styles.title}>Checking you in…</Text>
            </>
          )}

          {state.status === 'done' && (
            <>
              <View style={styles.icon}>
                <CircleCheck size={30} color={t.colors.success} />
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
              <View style={[styles.icon, { backgroundColor: t.colors.dangerSoft }]}>
                <TriangleAlert size={28} color={t.colors.danger} />
              </View>
              <Text style={styles.title}>Could not check you in</Text>
              <Text style={styles.body}>
                {state.message} You can still use the map and audio guides.
              </Text>
            </>
          )}

          <Pressable style={styles.button} onPress={() => router.replace('/')}>
            <MapPin size={16} color={t.colors.onBrand} />
            <Text style={styles.buttonText}>Explore the campus</Text>
          </Pressable>
        </View>
      </View>
    </>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: t.colors.bg,
  },
  card: {
    alignItems: 'center',
    backgroundColor: t.colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...t.shadow.soft,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: t.colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 19,
    lineHeight: 26,
    color: t.colors.text,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: t.colors.textMuted,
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
    backgroundColor: t.colors.brandDeep,
    marginTop: spacing.xl,
  },
  buttonText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: t.colors.onBrand,
  },
})
