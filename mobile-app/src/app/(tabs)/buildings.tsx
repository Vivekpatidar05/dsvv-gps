import { useMemo, useState } from 'react'
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Building2, ChevronRight, Clock, Footprints, Layers } from 'lucide-react-native'
import * as Location from 'expo-location'
import { useEffect } from 'react'
import { usePlaces } from '@/hooks/usePlaces'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { toThumbnailUrl } from '@/lib/details'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { categoryKey, useI18n, useLocalised, type StrKey } from '@/lib/i18n'
import { GradientTile, GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import type { Place } from '@/lib/places'
import { FilterChips, Pill } from '@/components/ui/Chips'
import { SearchField } from '@/components/ui/SearchField'
import { OfflineNotice } from '@/components/OfflineNotice'
import { FadeInUp, PressCard } from '@/components/ui/Motion'
import { ListSkeleton } from '@/components/ui/Shimmer'

type CategoryFilter = 'all' | 'academic' | 'hostel' | 'temple' | 'admin' | 'sports' | 'facility'

const FILTER_KEYS: { value: CategoryFilter; labelKey: StrKey }[] = [
  { value: 'all', labelKey: 'catAll' },
  { value: 'academic', labelKey: 'catAcademic' },
  { value: 'hostel', labelKey: 'catHostel' },
  { value: 'temple', labelKey: 'catTemple' },
  { value: 'admin', labelKey: 'catAdmin' },
  { value: 'sports', labelKey: 'catSports' },
  { value: 'facility', labelKey: 'catFacility' },
]

/**
 * The whole campus as a scrollable list.
 *
 * Sorted by how far away each building is once location is available, because
 * a visitor standing on campus almost always wants the nearest match — and
 * alphabetical order is useless when you do not know what anything is called.
 */
export default function BuildingsScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const { places, loading, error, stale, cachedAt, reload } = usePlaces()
  // Home's category tiles open this screen already filtered.
  const params = useLocalSearchParams<{ category?: string }>()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [here, setHere] = useState<Location.LocationObject | null>(null)

  useEffect(() => {
    const incoming = params.category
    if (incoming && FILTER_KEYS.some((filter) => filter.value === incoming)) {
      setCategory(incoming as CategoryFilter)
    }
  }, [params.category])

  useEffect(() => {
    let cancelled = false
    // The original call — see the note in the home screen.
    Location.getForegroundPermissionsAsync()
      .then(({ granted }) => (granted ? Location.getCurrentPositionAsync({}) : null))
      .then((position) => {
        if (!cancelled && position) setHere(position)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const buildings = useMemo(
    () => places.filter((place) => place.kind === 'building'),
    [places],
  )

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()

    const filtered = buildings.filter((place) => {
      if (category !== 'all' && place.category !== category) return false
      if (!term) return true
      return (
        place.name.toLowerCase().includes(term) ||
        (place.nameHi ?? '').toLowerCase().includes(term) ||
        place.altNames.some((alias) => alias.toLowerCase().includes(term)) ||
        (place.shortDesc ?? '').toLowerCase().includes(term) ||
        (place.shortDescHi ?? '').toLowerCase().includes(term) ||
        (place.category ?? '').toLowerCase().includes(term)
      )
    })

    if (!here) return filtered.sort((a, b) => a.name.localeCompare(b.name))

    return filtered
      .map((place) => ({ place, metres: distanceMetres(here.coords, place) }))
      .sort((a, b) => a.metres - b.metres)
      .map((entry) => entry.place)
  }, [buildings, search, category, here])

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <GradientView colors={t.gradients.brand} style={styles.header}>
        <Text style={styles.title}>{tr('campusBuildings')}</Text>
        <Text style={styles.subtitle}>
          {loading
            ? tr('loading')
            : here
              ? tr('nPlacesNearest', { n: buildings.length })
              : tr('nPlacesOnCampus', { n: buildings.length })}
        </Text>
      </GradientView>

      <View style={styles.searchLift}>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder={tr('searchBuilding')}
        />
      </View>
      <FilterChips
        options={FILTER_KEYS.map((entry) => ({ value: entry.value, label: tr(entry.labelKey) }))}
        value={category}
        onChange={setCategory}
      />

      {stale && (
        <View style={styles.noticeWrap}>
          <OfflineNotice cachedAt={cachedAt} />
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
        keyboardShouldPersistTaps="handled"
      >
        {loading && buildings.length === 0 && <ListSkeleton count={6} />}

        {error && !loading && <Text style={styles.error}>{error}</Text>}

        {!loading && visible.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Building2 size={24} color={t.colors.accent} />
            </View>
            <Text style={styles.emptyTitle}>
              {buildings.length === 0 ? tr('noBuildingsYet') : tr('nothingMatches')}
            </Text>
            <Text style={styles.emptyBody}>
              {buildings.length === 0 ? tr('buildingsAppear') : tr('tryDifferentSearch')}
            </Text>
          </View>
        )}

        {visible.map((place, index) => (
          <FadeInUp key={place.id} index={index}>
            <BuildingRow
              place={place}
              metres={here ? distanceMetres(here.coords, place) : null}
              onPress={() =>
                router.push({ pathname: '/building/[slug]', params: { slug: place.slug! } })
              }
            />
          </FadeInUp>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

function BuildingRow({
  place,
  metres,
  onPress,
}: {
  place: Place
  metres: number | null
  onPress: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const tone = t.categoryColor(place.category ?? '')
  const catKey = categoryKey(place.category)

  return (
    <PressCard style={styles.row} onPress={onPress}>
      {/* The building's own photograph where there is one; a drawn category
          icon otherwise — a photograph is how someone recognises the place
          they walked past this morning. */}
      <GradientTile colors={t.categoryGradient(place.category)} size={56} radius={16}>
        {place.coverPhoto ? (
          <CoverImage
            uri={toThumbnailUrl(place.coverPhoto)}
            fallbackUri={place.coverPhoto}
            recyclingKey={place.id}
          />
        ) : (
          <CategoryIcon category={place.category} size={24} color={t.colors.onBrand} />
        )}
      </GradientTile>

      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>
          {localised(place.name, place.nameHi)}
        </Text>
        {place.shortDesc ? (
          <Text style={styles.rowDesc} numberOfLines={1}>
            {localised(place.shortDesc, place.shortDescHi)}
          </Text>
        ) : null}

        <View style={styles.rowMeta}>
          <Pill
            label={catKey ? tr(catKey) : (place.category ?? tr('placeWord'))}
            tone={tone}
          />
          {metres !== null && (
            <View style={styles.distance}>
              <Footprints size={12} color={t.colors.textMuted} />
              <Text style={styles.distanceText}>
                {tr('distanceAway', { distance: formatDistance(metres) })}
              </Text>
            </View>
          )}
        </View>
      </View>

      <ChevronRight size={20} color={t.colors.textMuted} />
    </PressCard>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
  },
  title: { fontFamily: fonts.heading, fontSize: 26, color: t.colors.onBrand },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.78)',
    marginTop: 3,
  },
  searchLift: { marginTop: -24 },
  noticeWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  list: { padding: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xxl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...t.shadow.soft,
  },
  rowBody: { flex: 1 },
  rowName: { fontFamily: fonts.heading, fontSize: 16, color: t.colors.text },
  rowDesc: { fontFamily: fonts.body, fontSize: 13, color: t.colors.textMuted, marginTop: 1 },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  distance: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  distanceText: { fontFamily: fonts.body, fontSize: 11, color: t.colors.textMuted },
  error: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: t.colors.danger,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
    color: t.colors.text,
    marginTop: spacing.md,
  },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
})
