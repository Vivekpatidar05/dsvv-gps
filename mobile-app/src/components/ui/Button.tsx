import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import type { ReactNode } from 'react'
import { colors, fonts, gradients, radius, shadow, spacing, type Gradient } from '@/lib/theme'
import { GradientView } from './Gradient'

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
type Size = 'md' | 'lg'

const GRADIENT_FOR: Partial<Record<Variant, Gradient>> = {
  primary: gradients.brand,
  accent: gradients.saffron,
  danger: gradients.clay,
}

/**
 * One button for the whole app.
 *
 * Filled variants are painted with a gradient rather than a flat colour. On a
 * screen this is the difference between a control that looks drawn and one
 * that looks placed — and buttons are what anyone judging the app touches
 * first.
 *
 * Two details do the rest: every press dims and shrinks very slightly, so taps
 * feel physical; and heights are fixed per size, so a row lines up exactly
 * whether or not each button carries an icon.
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
  const gradient = GRADIENT_FOR[variant]
  const height = size === 'lg' ? 54 : 46
  const corner = size === 'lg' ? radius.lg : radius.md

  const content = (
    <>
      {loading ? (
        <ActivityIndicator size="small" color={gradient ? colors.white : colors.indigo} />
      ) : (
        <>
          {icon}
          {label ? (
            <Text
              style={[
                styles.label,
                size === 'lg' && styles.labelLg,
                gradient ? styles.onGradient : styles.onSurface,
                variant === 'ghost' && styles.ghostText,
              ]}
              numberOfLines={1}
            >
              {label}
            </Text>
          ) : null}
          {iconRight}
        </>
      )}
    </>
  )

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        { height, borderRadius: corner },
        fullWidth && styles.fullWidth,
        gradient ? shadow.soft : null,
        pressed && styles.pressed,
        inactive && styles.inactive,
        style,
      ]}
    >
      {gradient ? (
        <GradientView
          colors={gradient}
          style={[styles.inner, { height, borderRadius: corner, overflow: 'hidden' }]}
        >
          <View style={styles.row}>{content}</View>
        </GradientView>
      ) : (
        <View
          style={[
            styles.inner,
            styles.row,
            { height, borderRadius: corner },
            variant === 'secondary' && styles.secondary,
          ]}
        >
          {content}
        </View>
      )}
    </Pressable>
  )
}

/** Circular icon-only button — back arrows, map controls, close. */
export function IconButton({
  onPress,
  children,
  tone = 'light',
  label,
  size = 44,
  gradient,
}: {
  onPress: () => void
  children: ReactNode
  tone?: 'light' | 'dark' | 'blur'
  label: string
  size?: number
  gradient?: Gradient
}) {
  const shape = { width: size, height: size, borderRadius: size / 2 }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [shape, shadow.soft, pressed && styles.pressed]}
    >
      {gradient ? (
        <GradientView colors={gradient} style={[shape, styles.centre, { overflow: 'hidden' }]}>
          {children}
        </GradientView>
      ) : (
        <View
          style={[
            shape,
            styles.centre,
            tone === 'light' && styles.iconLight,
            tone === 'dark' && styles.iconDark,
            tone === 'blur' && styles.iconBlur,
          ]}
        >
          {children}
        </View>
      )}
    </Pressable>
  )
}

/** Groups actions with consistent spacing. */
export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={styles.buttonRow}>{children}</View>
}

const styles = StyleSheet.create({
  inner: { alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  centre: { alignItems: 'center', justifyContent: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  secondary: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  // Subtle on purpose: enough to feel, not enough to notice.
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  inactive: { opacity: 0.45 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  labelLg: { fontSize: 16 },
  onGradient: { color: colors.white },
  onSurface: { color: colors.ink },
  ghostText: { color: colors.indigo },
  iconLight: { backgroundColor: colors.white },
  iconDark: { backgroundColor: colors.ink },
  iconBlur: { backgroundColor: 'rgba(255,255,255,0.94)' },
  buttonRow: { flexDirection: 'row', gap: spacing.sm },
})
