import { useMemo, useState } from 'react'
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Search, X } from 'lucide-react-native'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'
import type { Place } from '@/lib/places'

const MAX_RESULTS = 6

/**
 * Search over the places already loaded for the map.
 *
 * Filtering in memory rather than querying: the whole campus is a few dozen
 * rows that the map has fetched anyway, so results appear as the visitor types
 * with no network round trip — which matters on patchy campus mobile data.
 */
export function PlaceSearch({
  places,
  onSelect,
}: {
  places: Place[]
  onSelect: (place: Place) => void
}) {
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)

  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return []

    return places
      .filter(
        (place) =>
          place.name.toLowerCase().includes(term) ||
          (place.shortDesc ?? '').toLowerCase().includes(term) ||
          (place.category ?? '').toLowerCase().includes(term),
      )
      .slice(0, MAX_RESULTS)
  }, [places, query])

  function choose(place: Place) {
    onSelect(place)
    setQuery('')
    setFocused(false)
    Keyboard.dismiss()
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.field}>
        <Search size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          placeholder="Search buildings and temples"
          placeholderTextColor={colors.muted}
          style={styles.input}
          returnKeyType="search"
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
            <X size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>

      {focused && query.trim().length > 0 && (
        <View style={styles.results}>
          {results.length === 0 ? (
            <Text style={styles.empty}>Nothing on campus matches “{query.trim()}”.</Text>
          ) : (
            results.map((place, index) => (
              <Pressable
                key={place.id}
                onPress={() => choose(place)}
                style={[styles.result, index > 0 && styles.resultDivider]}
              >
                <View style={[styles.dot, { backgroundColor: place.color }]} />
                <View style={styles.resultText}>
                  <Text style={styles.resultName} numberOfLines={1}>
                    {place.name}
                  </Text>
                  {place.shortDesc ? (
                    <Text style={styles.resultDesc} numberOfLines={1}>
                      {place.shortDesc}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ))
          )}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: spacing.lg,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    height: 48,
    ...shadow.soft,
  },
  input: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    padding: 0,
  },
  results: {
    marginTop: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadow.lift,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  resultDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  resultText: {
    flex: 1,
  },
  resultName: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.ink,
  },
  resultDesc: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    marginTop: 1,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
    padding: spacing.lg,
  },
})
