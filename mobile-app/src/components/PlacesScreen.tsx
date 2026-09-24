import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import { ArrowDownAZ, Bookmark, DoorOpen, Search } from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { useIndoor } from '@/hooks/useCampusExtras'
import { placeKey, useSavedPlaces } from '@/lib/saved-places'
import { categoryKey, useI18n, useLocalised } from '@/lib/i18n'
import { DESTINATION_KINDS, INDOOR_KIND_KEYS, floorLabel } from '@/lib/indoor-labels'
import { distanceMetres } from '@/lib/geo'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { CampusHeader } from './ui/CampusHeader'
import { CollapsingHeaderScrollView } from './ui/CollapsingHeader'
import { SearchField } from './ui/SearchField'
import { FilterChips } from './ui/Chips'
import { PlaceRow } from './ui/PlaceRow'
import { ListSkeleton } from './ui/Shimmer'
import { Button } from './ui/Button'
import { OfflineNotice } from './OfflineNotice'

export function PlacesScreen({ savedOnly = false }: { savedOnly?: boolean }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const router = useRouter()
  const params = useLocalSearchParams<{ category?: string }>()
  const query = usePlaces()
  const saved = useSavedPlaces()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sortByName, setSortByName] = useState(false)
  const [here, setHere] = useState<Location.LocationObject | null>(null)

  useEffect(() => {
    setCategory(params.category || 'all')
  }, [params.category])
  useEffect(() => {
    let cancelled = false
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

  const places = useMemo(() => {
    const current = query.places.filter((place) => place.slug)
    if (!savedOnly) return current
    const fresh = new Map(current.map((place) => [placeKey(place), place]))
    return saved.places.map((place) => fresh.get(placeKey(place)) ?? place)
  }, [query.places, saved.places, savedOnly])
  const filters = useMemo(
    () => [
      { value: 'all', label: tr('catAll') },
      ...Array.from(
        new Set(
          places
            .map((place) => place.category)
            .filter((category): category is string => Boolean(category)),
        ),
      ).map((value) => {
        const key = categoryKey(value)
        return { value, label: key ? tr(key) : value }
      }),
    ],
    [places, tr],
  )
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    const result = places.filter(
      (place) =>
        (category === 'all' || place.category === category) &&
        (!term ||
          [
            place.name,
            place.nameHi,
            place.shortDesc,
            place.shortDescHi,
            place.category,
            ...(place.altNames ?? []),
          ].some((value) => value?.toLowerCase().includes(term))),
    )
    if (here && !sortByName)
      return result.sort((a, b) => distanceMetres(here.coords, a) - distanceMetres(here.coords, b))
    if (sortByName)
      return result.sort((a, b) =>
        (localised(a.name, a.nameHi) ?? a.name).localeCompare(
          localised(b.name, b.nameHi) ?? b.name,
        ),
      )
    return result
  }, [places, search, category, here, sortByName, localised])
  const loading = savedOnly ? !saved.ready && !saved.loadFailed : query.loading

  // Rooms and offices mapped inside buildings, so a search for "Registrar"
  // finds the office, not just the building it is in.
  const { byBuilding } = useIndoor()
  const rooms = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (savedOnly || !term) return []
    const buildings = new Map(query.places.filter((place) => place.kind === 'building').map((place) => [place.id, place]))
    const found: { id: string; name: string; meta: string; slug: string }[] = []
    for (const indoor of byBuilding.values()) {
      const building = buildings.get(indoor.buildingId)
      if (!building?.slug) continue
      for (const place of indoor.places) {
        if (!DESTINATION_KINDS.has(place.kind)) continue
        const matches = [place.name, place.nameHi, tr(INDOOR_KIND_KEYS[place.kind])].some((value) =>
          value?.toLowerCase().includes(term),
        )
        if (!matches) continue
        found.push({
          id: place.id,
          name: localised(place.name, place.nameHi) ?? tr(INDOOR_KIND_KEYS[place.kind]),
          meta: `${localised(building.name, building.nameHi) ?? building.name} · ${floorLabel(place.floor, tr)}`,
          slug: building.slug,
        })
      }
    }
    return found.slice(0, 6)
  }, [search, savedOnly, query.places, byBuilding, localised, tr])

  // One scrolling page, title and search included. They used to sit above
  // the list and stay put, which left a list of saved places about half the
  // screen to scroll in; now they leave with the page and the header returns
  // on the first scroll up.
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <CollapsingHeaderScrollView
        header={<CampusHeader />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={query.refreshing}
            onRefresh={query.reload}
            tintColor={t.colors.accent}
          />
        }
      >
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>{tr(savedOnly ? 'savedEyebrow' : 'placesEyebrow')}</Text>
          <Text style={styles.title}>{tr(savedOnly ? 'savedTitle' : 'placesTitle')}</Text>
          <Text style={styles.subtitle}>
            {tr(savedOnly ? 'savedSubtitle' : 'placesSubtitle')}
          </Text>
        </View>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder={tr(savedOnly ? 'searchSaved' : 'searchPlaces')}
        />
        {!savedOnly && <FilterChips options={filters} value={category} onChange={setCategory} />}
        <View style={styles.resultHead}>
          <Text style={styles.count}>
            {loading && places.length === 0
              ? tr('loading')
              : tr(visible.length === 1 ? 'placeOne' : 'placeMany', { n: visible.length })}
          </Text>
          <Pressable
            style={styles.sort}
            accessibilityRole="button"
            accessibilityLabel={tr('sortPlaces')}
            accessibilityState={{ selected: sortByName }}
            onPress={() => setSortByName((value) => !value)}
          >
            <ArrowDownAZ size={14} color={t.colors.accent} />
            <Text style={styles.sortLabel}>
              {sortByName ? tr('sortName') : here ? tr('sortNearest') : tr('sortFeatured')}
            </Text>
          </Pressable>
        </View>
        {query.stale && (
          <View style={styles.notice}>
            <OfflineNotice cachedAt={query.cachedAt} />
          </View>
        )}
        <View style={styles.list}>
          {loading && places.length === 0 && <ListSkeleton count={5} />}
          {savedOnly && saved.loadFailed && (
            <Text style={styles.error}>{tr('savedLoadFailed')}</Text>
          )}
          {!savedOnly && query.error && (
            <Pressable accessibilityRole="button" onPress={query.reload}>
              <Text style={styles.error}>
                {query.error} {tr('tapToRetry')}
              </Text>
            </Pressable>
          )}
          {rooms.length > 0 && (
            <View style={styles.rooms}>
              <Text style={styles.roomsTitle}>{tr('roomsTitle')}</Text>
              {rooms.map((room) => (
                <Pressable
                  key={room.id}
                  style={styles.roomRow}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: '/indoor/[slug]',
                      params: { slug: room.slug, room: room.id },
                    })
                  }
                >
                  <DoorOpen size={18} color={t.colors.accent} />
                  <View style={styles.roomCopy}>
                    <Text style={styles.roomName}>{room.name}</Text>
                    <Text style={styles.roomMeta}>{room.meta}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
          {!loading && !(savedOnly && saved.loadFailed) && visible.length === 0 && rooms.length === 0 && (
            <View style={styles.empty}>
              {savedOnly ? (
                <Bookmark size={38} color={t.colors.accent} />
              ) : (
                <Search size={38} color={t.colors.accent} />
              )}
              <Text style={styles.emptyTitle}>
                {tr(savedOnly && places.length === 0 ? 'savedEmptyTitle' : 'nothingMatches')}
              </Text>
              <Text style={styles.emptyBody}>
                {tr(savedOnly && places.length === 0 ? 'savedEmptyBody' : 'tryDifferentSearch')}
              </Text>
              {savedOnly && places.length === 0 && (
                <Button
                  label={tr('startExploring')}
                  onPress={() => router.push('/buildings')}
                  style={styles.emptyAction}
                />
              )}
            </View>
          )}
          {visible.map((place) => (
            <PlaceRow
              key={placeKey(place)}
              place={place}
              metres={here ? distanceMetres(here.coords, place) : null}
            />
          ))}
        </View>
      </CollapsingHeaderScrollView>
    </SafeAreaView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    heading: { paddingHorizontal: 22, paddingTop: 13, paddingBottom: 19 },
    eyebrow: { ...text.overline, color: t.colors.accent },
    title: { ...text.display, color: t.colors.text, marginVertical: 9 },
    subtitle: { ...text.small, color: t.colors.textMuted },
    resultHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 22,
      marginTop: 6,
      marginBottom: 8,
    },
    count: { ...text.caption, color: t.colors.textMuted },
    sort: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
    sortLabel: { ...text.captionMd, color: t.colors.accent },
    content: { paddingBottom: 24 },
    list: { paddingHorizontal: 22 },
    notice: { paddingHorizontal: 22 },
    error: { ...text.small, color: t.colors.danger, paddingVertical: 16 },
    empty: { alignItems: 'center', paddingVertical: 45, paddingHorizontal: 15 },
    emptyTitle: {
      ...text.display,
      fontSize: 26,
      lineHeight: 35,
      color: t.colors.text,
      marginTop: 15,
      marginBottom: 10,
      textAlign: 'center',
    },
    emptyBody: { ...text.small, color: t.colors.textMuted, textAlign: 'center' },
    emptyAction: { alignSelf: 'stretch', marginTop: 22 },
    rooms: { marginBottom: 12 },
    roomsTitle: { ...text.overline, color: t.colors.accent, marginBottom: 6 },
    roomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.colors.border,
    },
    roomCopy: { flex: 1 },
    roomName: { ...text.bodyMd, color: t.colors.text },
    roomMeta: { ...text.caption, color: t.colors.textMuted, marginTop: 2 },
  })
