import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import {
  Camera,
  CameraOff,
  Clock,
  Compass,
  Landmark,
  Navigation,
  Shirt,
  Sparkles,
} from 'lucide-react-native'
import { fetchTouristSpotBySlug } from '@/lib/details'
import { useCachedQuery } from '@/hooks/useCachedQuery'
import { useAudioGuide } from '@/hooks/useAudioGuide'
import { touristCategoryLabel } from '@/lib/tourist'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import type { TouristSpot } from '@/types/database'
import { AudioGuide } from '@/components/AudioGuide'
import { OfflineNotice } from '@/components/OfflineNotice'
import { PanoramaViewer } from '@/components/PanoramaViewer'
import { PhotoGallery } from '@/components/PhotoGallery'
import { DetailHero } from '@/components/detail/DetailHero'
import { DetailTabs, type DetailTab } from '@/components/detail/DetailTabs'
import { DetailState, Fact, Paragraph, SectionTitle } from '@/components/DetailScaffold'
import { Button, ButtonRow } from '@/components/ui/Button'

export default function TouristSpotDetailScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const router = useRouter()
  const [tab, setTab] = useState<DetailTab>('info')

  const query = useCachedQuery(slug ? `spot:${slug}` : null, () =>
    fetchTouristSpotBySlug(slug!),
  )
  const spot: TouristSpot | null = query.data ?? null

  const guide = useAudioGuide({
    description: spot?.description ?? null,
    descriptionHi: spot?.description_hi ?? null,
    descriptionSa: spot?.description_sa ?? null,
    ready: spot !== null,
  })

  if (query.loading || query.error || spot === null) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true, title: 'Tourist spot' }} />
        <DetailState
          loading={query.loading}
          error={query.error}
          notFound={!query.loading && !query.error && spot === null}
        />
      </>
    )
  }

  return (
    <>
      {/* The hero carries its own back button, so no native header. */}
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <DetailHero
          name={spot.name}
          category={spot.category}
          categoryLabel={touristCategoryLabel(spot.category)}
          tone={t.spotColor}
          coverPhoto={spot.cover_photo}
          meta={spot.best_visit_time ? `Best: ${spot.best_visit_time}` : null}
        />

        <View style={styles.body}>
          {query.stale && <OfflineNotice cachedAt={query.cachedAt} />}

          {spot.short_desc ? <Text style={styles.lede}>{spot.short_desc}</Text> : null}

          {/* Above anything else: someone deciding whether to walk over needs
              the rules, not the history. */}
          {spot.dress_code ? (
            <View style={styles.notice}>
              <Shirt size={16} color={t.colors.accent} />
              <View style={styles.noticeBody}>
                <Text style={styles.noticeLabel}>Dress code</Text>
                <Text style={styles.noticeText}>{spot.dress_code}</Text>
              </View>
            </View>
          ) : null}

          {!spot.photography_allowed && (
            <View style={styles.warning}>
              <CameraOff size={16} color={t.colors.danger} />
              <Text style={styles.warningText}>Photography is not permitted here</Text>
            </View>
          )}

          <ButtonRow>
            <Button
              label="Navigate"
              variant="primary"
              icon={<Navigation size={16} color={t.colors.onBrand} />}
              onPress={() =>
                router.push({
                  pathname: '/navigate',
                  params: {
                    name: spot.name,
                    lat: String(spot.latitude),
                    lng: String(spot.longitude),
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
                    name: spot.name,
                    lat: String(spot.latitude),
                    lng: String(spot.longitude),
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
            photoCount={spot.photos.length}
            hasPanorama={Boolean(spot.panorama_url)}
          />

          {tab === 'info' && (
            <View>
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
              <View style={styles.facts}>
                <Fact icon={Clock} label="Best time" value={spot.best_visit_time} />
                <Fact icon={Sparkles} label="Period" value={spot.historical_period} />
                <Fact icon={Shirt} label="Dress code" value={spot.dress_code} />
                <Fact
                  icon={Camera}
                  label="Photography"
                  value={spot.photography_allowed ? 'Allowed' : 'Not permitted'}
                />
                <Fact
                  icon={Landmark}
                  label="Category"
                  value={touristCategoryLabel(spot.category)}
                />
              </View>
            </View>
          )}

          {tab === 'photos' && <PhotoGallery photos={spot.photos} />}

          {tab === 'panorama' && spot.panorama_url && (
            <PanoramaViewer url={spot.panorama_url} />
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
  notice: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: t.colors.accentSoft,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  noticeBody: { flex: 1 },
  noticeLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: t.colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  noticeText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: t.colors.text,
    marginTop: 1,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: t.colors.dangerSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  warningText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: t.colors.danger },
  facts: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    ...t.shadow.soft,
  },
})
