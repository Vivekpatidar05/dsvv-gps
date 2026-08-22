import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import {
  Accessibility,
  Building2,
  Clock,
  Compass,
  Layers,
  Navigation,
  Phone,
  Users,
} from 'lucide-react-native'
import { fetchBuildingBySlug, logBuildingView } from '@/lib/details'
import { useCachedQuery } from '@/hooks/useCachedQuery'
import { useAudioGuide } from '@/hooks/useAudioGuide'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import type { Building } from '@/types/database'
import { AudioGuide } from '@/components/AudioGuide'
import { OfflineNotice } from '@/components/OfflineNotice'
import { PanoramaViewer } from '@/components/PanoramaViewer'
import { PhotoGallery } from '@/components/PhotoGallery'
import { DetailHero } from '@/components/detail/DetailHero'
import { DetailTabs, type DetailTab } from '@/components/detail/DetailTabs'
import { DetailState, Fact, Paragraph, SectionTitle } from '@/components/DetailScaffold'
import { Button, ButtonRow } from '@/components/ui/Button'

/** '09:30:00' -> '9:30 am' */
function formatTime(value: string | null): string | null {
  if (!value) return null
  const [hourText, minute] = value.split(':')
  const hour = Number(hourText)
  const suffix = hour < 12 ? 'am' : 'pm'
  const display = hour % 12 === 0 ? 12 : hour % 12
  return `${display}:${minute} ${suffix}`
}

const CATEGORY_LABELS: Record<string, string> = {
  academic: 'Academic',
  hostel: 'Hostel',
  temple: 'Temple',
  admin: 'Administration',
  sports: 'Sports',
  facility: 'Facility',
}

export default function BuildingDetailScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const router = useRouter()
  const [tab, setTab] = useState<DetailTab>('info')

  const query = useCachedQuery(slug ? `building:${slug}` : null, () =>
    fetchBuildingBySlug(slug!),
  )
  const building: Building | null = query.data ?? null

  // Counted once the record is known, from cache or network alike.
  useEffect(() => {
    if (building) logBuildingView(building.id)
  }, [building])

  const guide = useAudioGuide({
    description: building?.description ?? null,
    descriptionHi: building?.description_hi ?? null,
    descriptionSa: building?.description_sa ?? null,
    ready: building !== null,
  })

  if (query.loading || query.error || building === null) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true, title: 'Building' }} />
        <DetailState
          loading={query.loading}
          error={query.error}
          notFound={!query.loading && !query.error && building === null}
        />
      </>
    )
  }

  const opens = formatTime(building.opens_at)
  const closes = formatTime(building.closes_at)
  const hours = opens && closes ? `${opens} – ${closes}` : opens
  const tone = t.categoryColor(building.category)

  return (
    <>
      {/* The hero carries its own back button, so no native header. */}
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <DetailHero
          name={building.name}
          category={building.category}
          categoryLabel={CATEGORY_LABELS[building.category] ?? building.category}
          tone={tone}
          coverPhoto={building.cover_photo}
          meta={hours ? `Open ${hours}` : null}
        />

        <View style={styles.body}>
          {query.stale && <OfflineNotice cachedAt={query.cachedAt} />}

          {building.short_desc ? (
            <Text style={styles.lede}>{building.short_desc}</Text>
          ) : null}

          <ButtonRow>
            <Button
              label="Navigate"
              variant="primary"
              icon={<Navigation size={16} color={t.colors.onBrand} />}
              onPress={() =>
                router.push({
                  pathname: '/navigate',
                  params: {
                    name: building.name,
                    lat: String(building.latitude),
                    lng: String(building.longitude),
                  },
                })
              }
              style={styles.flex}
            />
            <Button
              label="Point me"
              variant="secondary"
              icon={<Compass size={16} color={t.colors.text} />}
              onPress={() =>
                router.push({
                  pathname: '/ar',
                  params: {
                    name: building.name,
                    lat: String(building.latitude),
                    lng: String(building.longitude),
                  },
                })
              }
              style={styles.flex}
            />
          </ButtonRow>

          <AudioGuide guide={guide} />

          <DetailTabs
            value={tab}
            onChange={setTab}
            photoCount={building.photos.length}
            hasPanorama={Boolean(building.panorama_url)}
          />

          {tab === 'info' && (
            <View>
              {building.is_accessible && (
                <View style={styles.accessible}>
                  <Accessibility size={16} color={t.colors.success} />
                  <Text style={styles.accessibleText}>Step-free access available</Text>
                </View>
              )}

              {building.description ? (
                <>
                  <SectionTitle>About</SectionTitle>
                  <Paragraph>{building.description}</Paragraph>
                </>
              ) : null}

              <SectionTitle>Details</SectionTitle>
              <View style={styles.facts}>
                <Fact icon={Clock} label="Hours" value={hours} />
                <Fact icon={Layers} label="Floors" value={building.floor_count?.toString()} />
                <Fact icon={Users} label="Capacity" value={building.capacity} />
                <Fact icon={Phone} label="Contact" value={building.contact} />
                <Fact
                  icon={Building2}
                  label="Category"
                  value={CATEGORY_LABELS[building.category] ?? building.category}
                />
              </View>
            </View>
          )}

          {tab === 'photos' && <PhotoGallery photos={building.photos} />}

          {tab === 'panorama' && building.panorama_url && (
            <PanoramaViewer url={building.panorama_url} />
          )}
        </View>
      </ScrollView>
    </>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  content: { paddingBottom: spacing.xxl },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  lede: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: t.colors.textMuted,
    marginBottom: spacing.lg,
  },
  flex: { flex: 1 },
  accessible: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: t.colors.successSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.lg,
  },
  accessibleText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: t.colors.success },
  facts: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    ...t.shadow.soft,
  },
})
