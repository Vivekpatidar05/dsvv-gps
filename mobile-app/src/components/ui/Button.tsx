import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import type { ReactNode } from 'react'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent'
type Size = 'md' | 'lg'

/**
 * One button for the whole app.
 *
 * Two things here do most of the work in making the app feel considered rather
 * than assembled: every press dims and shrinks very slightly, so taps feel
 * physical instead of instant; and heights are fixed per size, so a row of
 * buttons lines up exactly regardless of whether each has an icon.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
}: {
  label: string
  onPress: () => void
  variant?: Variant
  size?: Size
  icon?: ReactNode
  iconRight?: ReactNode
  loading?: boolean
  disabled?: boolean
  fullWidth?: boolean
  style?: object
}) {
  const inactive = disabled || loading
  const palette = VARIANTS[variant]

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        palette.container,
        fullWidth && styles.fullWidth,
        pressed && styles.pressed,
        inactive && styles.inactive,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text.color} />
      ) : (
        <>
          {icon}
          <Text
            style={[styles.label, size === 'lg' && styles.labelLg, palette.text]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {iconRight}
        </>
      )}
    </Pressable>
  )
}

const VARIANTS: Record<Variant, { container: object; text: { color: string } }> = {
  primary: {
    container: { backgroundColor: colors.indigo, ...shadow.soft },
    text: { color: colors.white },
  },
  accent: {
    container: { backgroundColor: colors.saffron, ...shadow.soft },
    text: { color: colors.white },
  },
  secondary: {
    container: {
      backgroundColor: colors.white,
      borderWidth: 1.5,
      borderColor: colors.line,
    },
    text: { color: colors.ink },
  },
  ghost: {
    container: { backgroundColor: 'transparent' },
    text: { color: colors.indigo },
  },
}

/** Circular icon-only button — back arrows, map controls, close. */
export function IconButton({
  onPress,
  children,
  tone = 'light',
  label,
  size = 44,
}: {
  onPress: () => void
  children: ReactNode
  tone?: 'light' | 'dark' | 'blur'
  label: string
  size?: number
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [
        styles.icon,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'light' && styles.iconLight,
        tone === 'dark' && styles.iconDark,
        tone === 'blur' && styles.iconBlur,
        pressed && styles.pressed,
      ]}
    >
      {children}
    </Pressable>
  )
}

/** Groups actions along the bottom of a screen with consistent spacing. */
export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
  },
  md: { height: 46 },
  lg: { height: 54, borderRadius: radius.lg },
  fullWidth: { alignSelf: 'stretch' },
  // Scale is subtle on purpose: enough to feel, not enough to notice.
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  inactive: { opacity: 0.45 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  labelLg: { fontSize: 16 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  iconLight: { backgroundColor: colors.white, ...shadow.soft },
  iconDark: { backgroundColor: colors.ink },
  iconBlur: { backgroundColor: 'rgba(255,255,255,0.92)', ...shadow.soft },
  row: { flexDirection: 'row', gap: spacing.sm },
})
