import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Building2, Camera, Landmark, MapPin, TriangleAlert } from 'lucide-react-native'
import { supabase } from '@/lib/supabase'
import { isConfigured, missingEnv } from '@/lib/env'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

/**
 * Temporary scaffold check — replaced by the campus map in the next step.
 *
 * It deliberately queries Supabase rather than just rendering, because the one
 * thing worth proving before building screens is that the phone can reach the
 * same database the dashboard writes to, through the anonymous row level
 * security policies. A count coming back means the whole chain works.
 */
interface Counts {
  buildings: number
  touristSpots: number
  photoSpots: number
}

export default function HomeScreen() {
  const [counts, setCounts] = useState<Counts | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isConfigured) return
    let cancelled = false

    async function load() {
      try {
        const [buildings, touristSpots, photoSpots] = await Promise.all([
          supabase.from('buildings').select('*', { count: 'exact', head: true }),
          supabase.from('tourist_spots').select('*', { count: 'exact', head: true }),
          supabase.from('photo_spots').select('*', { count: 'exact', head: true }),
        ])

        const failure = buildings.error ?? touristSpots.error ?? photoSpots.error
        if (failure) throw new Error(failure.message)

        if (!cancelled) {
          setCounts({
            buildings: buildings.count ?? 0,
            touristSpots: touristSpots.count ?? 0,
            photoSpots: photoSpots.count ?? 0,
          })
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Could not reach Supabase.')
        }
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  if (!isConfigured) {
    return (
      <View style={styles.centered}>
        <View style={styles.warnIcon}>
          <TriangleAlert size={24} color={colors.saffron} />
        </View>
        <Text style={styles.title}>Setup needed</Text>
        <Text style={styles.body}>
          Copy mobile-app/.env.example to mobile-app/.env and fill in:
        </Text>
        {missingEnv.map((name) => (
          <Text key={name} style={styles.code}>
            {name}
          </Text>
        ))}
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.logoMark}>
            <MapPin size={20} color={colors.white} strokeWidth={2.5} />
          </View>
          <View>
            <Text style={styles.logoText}>DSVV GPS</Text>
            <Text style={styles.logoSub}>Campus companion</Text>
          </View>
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.title}>Connected</Text>
          <Text style={styles.body}>
            The app is reading the same database the admin dashboard writes to, through the
            anonymous access policies.
          </Text>

          {error ? (
            <View style={styles.errorBox}>
              <TriangleAlert size={16} color={colors.clay} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : counts === null ? (
            <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.indigo} />
          ) : (
            <View style={styles.stats}>
              <Stat icon={Building2} tint={colors.teal} label="Buildings" value={counts.buildings} />
              <Stat
                icon={Landmark}
                tint={colors.clay}
                label="Tourist spots"
                value={counts.touristSpots}
              />
              <Stat
                icon={Camera}
                tint={colors.saffron}
                label="Photo spots"
                value={counts.photoSpots}
              />
            </View>
          )}
        </View>
      </View>

      <Text style={styles.footer}>Dev Sanskriti Vishwavidyalaya, Haridwar</Text>
    </ScrollView>
  )
}

function Stat({
  icon: Icon,
  tint,
  label,
  value,
}: {
  icon: typeof Building2
  tint: string
  label: string
  value: number
}) {
  return (
    <View style={styles.stat}>
      <View style={[styles.statIcon, { backgroundColor: `${tint}1A` }]}>
        <Icon size={18} color={tint} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    padding: spacing.lg,
    paddingTop: spacing.xl,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    overflow: 'hidden',
    ...shadow.soft,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.indigo,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  logoMark: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.saffron,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.white,
  },
  logoSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
  },
  cardBody: {
    padding: spacing.lg,
  },
  warnIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.saffronLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  code: {
    fontFamily: 'monospace',
    fontSize: 12,
    color: colors.ink,
    backgroundColor: colors.paper,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    marginTop: spacing.sm,
  },
  stats: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontFamily: fonts.heading,
    fontSize: 24,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  statLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.muted,
    textAlign: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: '#B23B2E14',
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  errorText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.clay,
  },
  footer: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
})
