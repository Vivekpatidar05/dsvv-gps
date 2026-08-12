import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

/**
 * The horizontal filter row that sits under the search field on the map,
 * buildings and tourist screens.
 */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.chip, active && styles.chipActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/** Small tinted badge — category, status, and the facts on a list card. */
export function Pill({
  label,
  tone,
  icon,
}: {
  label: string
  tone: string
  icon?: React.ReactNode
}) {
  return (
    <View style={[styles.pill, { backgroundColor: `${tone}1F` }]}>
      {icon}
      <Text style={[styles.pillText, { color: tone }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  chip: {
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 1,
    ...shadow.soft,
  },
  chipActive: {
    backgroundColor: colors.indigo,
  },
  chipText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.muted,
  },
  chipTextActive: {
    color: colors.white,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    maxWidth: 200,
  },
  pillText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
  },
})
