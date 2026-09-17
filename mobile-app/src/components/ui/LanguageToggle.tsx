import { Pressable, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useThemedStyles } from '@/lib/ThemeContext'
import { useI18n, type Language } from '@/lib/i18n'

const OPTIONS: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिंदी' },
]

/**
 * The language switch in About — two segments, each labelled in its own
 * language so a reader who cannot read the current one still finds their own.
 */
export function LanguageToggle() {
  const styles = useThemedStyles(makeStyles)
  const { lang, setLang } = useI18n()

  return (
    <View style={styles.track} accessibilityRole="radiogroup">
      {OPTIONS.map((option) => {
        const active = option.value === lang
        return (
          <Pressable
            key={option.value}
            style={[styles.segment, active && styles.segmentActive]}
            onPress={() => setLang(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{option.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * The one-tap version for the home header. It shows the language a tap will
 * switch TO, not the current one — the reader who needs the switch most is the
 * one who cannot read the interface as it stands.
 */
export function LanguageButton() {
  const styles = useThemedStyles(makeStyles)
  const { lang, setLang } = useI18n()
  const next: Language = lang === 'en' ? 'hi' : 'en'

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined)
        setLang(next)
      }}
      style={styles.quick}
      accessibilityRole="button"
      accessibilityLabel={next === 'hi' ? 'हिंदी में बदलें' : 'Switch to English'}
      hitSlop={8}
    >
      <Text style={styles.quickText}>{next === 'hi' ? 'हिं' : 'EN'}</Text>
    </Pressable>
  )
}

const PAD = 4

const makeStyles = (t: Theme) => StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: t.colors.sunken,
    borderRadius: radius.md,
    padding: PAD,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    borderRadius: radius.sm,
  },
  segmentActive: {
    backgroundColor: t.colors.brand,
    ...t.shadow.soft,
  },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13.5, color: t.colors.textMuted },
  labelActive: { fontFamily: fonts.bodySemi, color: t.colors.onBrand },
  quick: {
    minWidth: 44,
    height: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: 22,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: t.colors.text,
  },
})
