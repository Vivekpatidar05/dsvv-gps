import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Search, X } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

/** The rounded search bar used at the top of the map, buildings and tourist tabs. */
export function SearchField({
  value,
  onChange,
  placeholder,
  onFocus,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onFocus?: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.field}>
      <Search size={18} color={t.colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor={t.colors.textMuted}
        style={styles.input}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="never"
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChange('')} hitSlop={10} accessibilityLabel="Clear search">
          <X size={18} color={t.colors.textMuted} />
        </Pressable>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    height: 52,
    marginHorizontal: spacing.lg,
    // The hairline does the work in dark mode, where a shadow on a dark card
    // against a dark ground is invisible.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    ...t.shadow.soft,
  },
  input: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: t.colors.text,
    padding: 0,
  },
})
