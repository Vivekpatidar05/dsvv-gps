import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams } from 'expo-router'
import { Accessibility } from 'lucide-react-native'
import { fetchBuildingBySlug, logBuildingView } from '@/lib/details'
import { useCachedQuery } from '@/hooks/useCachedQuery'
import { markerColorFor } from '@/lib/theme'
import { colors, fonts, radius, spacing } from '@/lib/theme'
import { useAudioGuide } from '@/hooks/useAudioGuide'
import type { Building } from '@/types/database'
import { AudioGuide } from '@/components/AudioGuide'
import { OfflineNotice } from '@/components/OfflineNotice'
import { PanoramaViewer } from '@/components/PanoramaViewer'
import { DetailScaffold, Fact, Paragraph, SectionTitle } from '@/components/DetailScaffold'
import { GuideMeButton } from '@/components/GuideMeButton'

/** '09:30:00' -> '9:30 am' */
function formatTime(value: string | null): string | null {
  if (!value) return null
  const [hourText, minute] = value.split(':')
  const hour = Number(hourText)
  const suffix = hour < 12 ? 'am' : 'pm'
  const display = hour % 12 === 0 ? 12 : hour % 12
  return `${display}:${minute} ${suffix}`
}

export default function BuildingDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>()

  /**
   * Cached per slug, so a building opened once stays readable when signal
   * drops later in the walk.
   */
  const query = useCachedQuery(slug ? `building:${slug}` : null, () =>
    fetchBuildingBySlug(slug!),
  )
  const building: Building | null = query.data ?? null

  // Counted once the record is known, whether it came from cache or network.
  useEffect(() => {
    if (building) logBuildingView(building.id)
  }, [building])

  const opens = formatTime(building?.opens_at ?? null)
  const closes = formatTime(building?.closes_at ?? null)

  const guide = useAudioGuide({
    description: building?.description ?? null,
    descriptionHi: building?.description_hi ?? null,
    descriptionSa: building?.description_sa ?? null,
    ready: building !== null,
  })

  return (
    <>
      <Stack.Screen options={{ title: building?.name ?? 'Building' }} />

      <DetailScaffold
        loading={query.loading}
        error={query.error}
        notFound={!query.loading && !query.error && building === null}
        photos={building?.photos ?? []}
      >
        {building && (
          <>
            <View style={styles.categoryRow}>
              <View
                style={[styles.dot, { backgroundColor: markerColorFor(building.category) }]}
              />
              <Text style={styles.category}>{building.category}</Text>
            </View>

            <Text style={styles.name}>{building.name}</Text>
            {building.short_desc ? (
              <Text style={styles.shortDesc}>{building.short_desc}</Text>
            ) : null}

            {building.is_accessible && (
              <View style={styles.accessible}>
                <Accessibility size={16} color={colors.teal} />
                <Text style={styles.accessibleText}>Step-free access available</Text>
              </View>
            )}

            <GuideMeButton
              name={building.name}
              latitude={building.latitude}
              longitude={building.longitude}
            />

            {query.stale && <OfflineNotice cachedAt={query.cachedAt} />}

            <AudioGuide guide={guide} />

            {building.panorama_url ? <PanoramaViewer url={building.panorama_url} /> : null}

            {building.description ? (
              <>
                <SectionTitle>About</SectionTitle>
                <Paragraph>{building.description}</Paragraph>
              </>
            ) : null}

            <SectionTitle>Details</SectionTitle>
            <Fact
              label="Opening hours"
              value={opens && closes ? `${opens} – ${closes}` : (opens ?? null)}
            />
            <Fact label="Floors" value={building.floor_count?.toString()} />
            <Fact label="Capacity" value={building.capacity} />
            <Fact label="Contact" value={building.contact} />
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
  accessible: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: '#0F7A5F1A',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
  accessibleText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.teal,
  },
})
