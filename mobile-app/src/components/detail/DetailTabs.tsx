import { Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, fonts, radius, spacing } from '@/lib/theme'

export type DetailTab = 'info' | 'photos' | 'panorama'

/**
 * Info / Photos / 360°, matching the design.
 *
 * Tabs a place does not have are hidden rather than disabled — a spot with no
 * panorama should not advertise a 360° view that turns out to be empty.
 */
export function DetailTabs({
  value,
  onChange,
  photoCount,
  hasPanorama,
}: {
  value: DetailTab
  onChange: (tab: DetailTab) => void
  photoCount: number
  hasPanorama: boolean
}) {
  const tabs: { key: DetailTab; label: string }[] = [
    { key: 'info', label: 'Info' },
    ...(photoCount > 0
      ? [{ key: 'photos' as const, label: `Photos ${photoCount}` }]
      : []),
    ...(hasPanorama ? [{ key: 'panorama' as const, label: '360°' }] : []),
  ]

  if (tabs.length === 1) return null

  return (
    <View style={styles.bar}>
      {tabs.map((tab) => {
        const active = tab.key === value
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.tab,
              active && styles.tabActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
    marginTop: spacing.lg,
  },
  tab: {
    flex: 1,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  tabActive: { backgroundColor: colors.indigo },
  pressed: { opacity: 0.8 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted },
  labelActive: { color: colors.white },
})
