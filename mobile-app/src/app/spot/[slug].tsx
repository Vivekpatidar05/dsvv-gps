import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams } from 'expo-router'
import { CameraOff } from 'lucide-react-native'
import { fetchTouristSpotBySlug } from '@/lib/details'
import { colors, fonts, radius, spacing, touristSpotColor } from '@/lib/theme'
import { useAudioGuide } from '@/hooks/useAudioGuide'
import type { TouristSpot } from '@/types/database'
import { AudioGuide } from '@/components/AudioGuide'
import { PanoramaViewer } from '@/components/PanoramaViewer'
import { DetailScaffold, Fact, Paragraph, SectionTitle } from '@/components/DetailScaffold'

export default function TouristSpotDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>()

  const [spot, setSpot] = useState<TouristSpot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!slug) return
    let cancelled = false

    setLoading(true)
    fetchTouristSpotBySlug(slug)
      .then((row) => {
        if (!cancelled) setSpot(row)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Could not load this place.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [slug])

  const guide = useAudioGuide({
    description: spot?.description ?? null,
    descriptionHi: spot?.description_hi ?? null,
    descriptionSa: spot?.description_sa ?? null,
    ready: spot !== null,
  })

  return (
    <>
      <Stack.Screen options={{ title: spot?.name ?? 'Tourist spot' }} />

      <DetailScaffold
        loading={loading}
        error={error}
        notFound={!loading && !error && spot === null}
        photos={spot?.photos ?? []}
      >
        {spot && (
          <>
            <View style={styles.categoryRow}>
              <View style={[styles.dot, { backgroundColor: touristSpotColor }]} />
              <Text style={styles.category}>{spot.category}</Text>
            </View>

            <Text style={styles.name}>{spot.name}</Text>
            {spot.short_desc ? <Text style={styles.shortDesc}>{spot.short_desc}</Text> : null}

            {/* Placed before the description on purpose: a visitor deciding
                whether to walk over needs the rules before the history. */}
            {spot.dress_code ? (
              <View style={styles.notice}>
                <Text style={styles.noticeLabel}>Dress code</Text>
                <Text style={styles.noticeText}>{spot.dress_code}</Text>
              </View>
            ) : null}

            {!spot.photography_allowed && (
              <View style={styles.warning}>
                <CameraOff size={16} color={colors.clay} />
                <Text style={styles.warningText}>Photography is not permitted here</Text>
              </View>
            )}

            <AudioGuide guide={guide} />

            {spot.panorama_url ? <PanoramaViewer url={spot.panorama_url} /> : null}

            {spot.description ? (
              <>
                <SectionTitle>About</SectionTitle>
                <Paragraph>{spot.description}</Paragraph>
              </>
            ) : null}

            {spot.spiritual_significance ? (
              <>
                <SectionTitle>Spiritual significance</SectionTitle>
                <Paragraph>{spot.spiritual_significance}</Paragraph>
              </>
            ) : null}

            <SectionTitle>Visiting</SectionTitle>
            <Fact label="Best time" value={spot.best_visit_time} />
            <Fact label="Period" value={spot.historical_period} />
            <Fact
              label="Photography"
              value={spot.photography_allowed ? 'Allowed' : 'Not permitted'}
            />
          </>
        )}
      </DetailScaffold>
    </>
  )
}

const styles = StyleSheet.create({
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  category: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  name: {
    fontFamily: fonts.heading,
    fontSize: 24,
    color: colors.ink,
    marginTop: spacing.xs,
  },
  shortDesc: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  notice: {
    backgroundColor: colors.saffronLight,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  noticeLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.saffron,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  noticeText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink,
    marginTop: 2,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: '#B23B2E1A',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
  warningText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.clay,
  },
})
