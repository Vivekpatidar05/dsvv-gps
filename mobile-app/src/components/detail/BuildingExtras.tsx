import { StyleSheet, Text, View } from 'react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n, useLocalised } from '@/lib/i18n'
import { facilitiesOf, type FloorGuideEntry } from '@/lib/building-details'

/**
 * The amenities inside a building, as a row of icons.
 *
 * Icons rather than a list of words because this is the part a visitor reads
 * while walking: whether there is drinking water is a glance, not a sentence.
 * Unknown keys are dropped by `facilitiesOf`, so a facility added to the
 * dashboard before the app knows about it goes unmentioned rather than
 * appearing to someone as `prayer_room`.
 */
export function FacilityGrid({ facilities }: { facilities: string[] | null | undefined }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()

  const items = facilitiesOf(facilities)
  if (items.length === 0) return null

  return (
    <View style={styles.chips}>
      {items.map(({ key, labelKey, icon: Icon }) => (
        <View key={key} style={styles.chip}>
          <Icon size={15} color={t.colors.brand} />
          <Text style={styles.chipText}>{tr(labelKey)}</Text>
        </View>
      ))}
    </View>
  )
}

/**
 * What is on each floor, in the order the dashboard put them.
 *
 * The floor's name sits in a fixed-width badge so the uses line up down the
 * page and the whole thing reads as a list to walk up, which is how it will be
 * used — standing in a stairwell deciding whether to keep climbing.
 */
export function FloorGuide({ floors }: { floors: FloorGuideEntry[] }) {
  const styles = useThemedStyles(makeStyles)
  const localised = useLocalised()
  if (floors.length === 0) return null

  return (
    <View style={styles.floors}>
      {floors.map((row, index) => (
        <View key={`${row.floor}-${index}`} style={styles.floorRow}>
          <View style={styles.floorBadge}>
            <Text style={styles.floorBadgeText} numberOfLines={1}>
              {localised(row.floor, row.floor_hi)}
            </Text>
          </View>
          <Text style={styles.floorUse}>{localised(row.use, row.use_hi)}</Text>
        </View>
      ))}
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 13, color: t.colors.text },

  floors: { marginTop: spacing.sm, gap: spacing.sm },
  floorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: spacing.md,
  },
  floorBadge: {
    minWidth: 74,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: t.colors.brandSoft,
    alignItems: 'center',
  },
  floorBadgeText: { fontFamily: fonts.bodySemi, fontSize: 12, color: t.colors.brand },
  floorUse: { fontFamily: fonts.body, fontSize: 14, color: t.colors.text, flex: 1 },
})
