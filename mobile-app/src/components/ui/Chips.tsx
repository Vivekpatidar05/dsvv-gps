import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

/** Fixed so every chip is the same height whatever its label. */
const CHIP_HEIGHT = 36

/**
 * The horizontal filter row under the search field.
 *
 * Height is fixed and vertical padding is zero: chips were previously sized by
 * their text plus padding, so the row grew taller than it needed to and looked
 * like it was expanding downwards. A fixed height with centred content keeps
 * the row exactly one chip tall.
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
    <View style={styles.wrap}>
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
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.chip,
                active && styles.chipActive,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

/** Small tinted badge — category, status, and facts on a list card. */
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
  wrap: { height: CHIP_HEIGHT + spacing.md * 2, justifyContent: 'center' },
  row: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  chip: {
    height: CHIP_HEIGHT,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.lg,
  },
  chipActive: {
    backgroundColor: colors.indigo,
    borderColor: colors.indigo,
    ...shadow.soft,
  },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted },
  chipTextActive: { color: colors.white },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    height: 22,
    maxWidth: 200,
  },
  pillText: { fontFamily: fonts.bodyMedium, fontSize: 11 },
})
