import { useEffect, useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { Moon, Smartphone, Sun } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import {
  useAppearanceControls,
  useTheme,
  useThemedStyles,
  type Preference,
} from '@/lib/ThemeContext'

const OPTIONS: { value: Preference; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'Auto', icon: Smartphone },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

/**
 * The appearance control, as a segmented switch rather than an on/off toggle.
 *
 * Three states, because "follow my phone" is a real preference and the most
 * useful default — a visitor who has set their handset to switch at sunset
 * expects a campus guide to come with them. A two-state switch would silently
 * drop that option, which is the usual mistake.
 *
 * The selected segment is a pill that slides between positions. Sliding is
 * what tells you the three are one control rather than three buttons.
 */
export function AppearanceToggle() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { preference, setPreference } = useAppearanceControls()

  const index = Math.max(0, OPTIONS.findIndex((option) => option.value === preference))
  const slide = useRef(new Animated.Value(index)).current
  // Measured rather than expressed as a percentage: the track's padding sits
  // inside its width, so a third of the track is wider than a segment and the
  // pill would drift further out of place with each position.
  const [segment, setSegment] = useState(0)

  useEffect(() => {
    Animated.spring(slide, {
      toValue: index,
      useNativeDriver: true,
      speed: 16,
      bounciness: 6,
    }).start()
  }, [index, slide])

  return (
    <View
      style={styles.track}
      accessibilityRole="radiogroup"
      onLayout={(event) =>
        setSegment((event.nativeEvent.layout.width - PAD * 2) / OPTIONS.length)
      }
    >
      {segment > 0 && (
        <Animated.View
          style={[
            styles.thumb,
            {
              width: segment,
              transform: [
                {
                  translateX: slide.interpolate({
                    inputRange: [0, OPTIONS.length - 1],
                    outputRange: [0, segment * (OPTIONS.length - 1)],
                  }),
                },
              ],
            },
          ]}
          pointerEvents="none"
        />
      )}

      {OPTIONS.map((option) => {
        const active = option.value === preference
        const Icon = option.icon
        return (
          <Pressable
            key={option.value}
            style={styles.segment}
            onPress={() => setPreference(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${option.label} appearance`}
          >
            <Icon
              size={15}
              color={active ? t.colors.onBrand : t.colors.textMuted}
              strokeWidth={active ? 2.4 : 2}
            />
            <Text style={[styles.label, active && styles.labelActive]}>{option.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** The one-tap version, for a screen with no room for three segments. */
export function AppearanceButton({ color }: { color?: string }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { mode, toggle } = useAppearanceControls()

  const spin = useRef(new Animated.Value(0)).current

  return (
    <Pressable
      onPress={() => {
        spin.setValue(0)
        Animated.timing(spin, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }).start()
        toggle()
      }}
      style={styles.quick}
      accessibilityRole="button"
      accessibilityLabel={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      hitSlop={8}
    >
      <Animated.View
        style={{
          transform: [
            {
              rotate: spin.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', '180deg'],
              }),
            },
          ],
        }}
      >
        {mode === 'dark' ? (
          <Sun size={18} color={color ?? t.colors.onBrand} />
        ) : (
          <Moon size={18} color={color ?? t.colors.onBrand} />
        )}
      </Animated.View>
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
  thumb: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: radius.sm,
    backgroundColor: t.colors.brand,
    ...t.shadow.soft,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: radius.sm,
  },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, color: t.colors.textMuted },
  labelActive: { fontFamily: fonts.bodySemi, color: t.colors.onBrand },
  quick: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
