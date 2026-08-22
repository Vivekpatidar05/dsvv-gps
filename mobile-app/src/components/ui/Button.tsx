import { useRef, type ReactNode } from 'react'
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { fonts, glow, radius, spacing, type Gradient, type GradientName } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { GradientView } from './Gradient'

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

/** Which variants are painted with a gradient, and with which one. */
const GRADIENT_FOR: Partial<Record<Variant, GradientName>> = {
  primary: 'brand',
  accent: 'saffron',
  danger: 'clay',
}

const HEIGHT: Record<Size, number> = { sm: 38, md: 48, lg: 56 }
const CORNER: Record<Size, number> = { sm: radius.sm, md: radius.md, lg: radius.md }

/**
 * One button for the whole app.
 *
 * Four things make a filled button read as expensive rather than merely
 * coloured, and all four are here:
 *
 * 1. A gradient fill, not a flat one. Flat colour reads as a placeholder.
 * 2. A shadow tinted with the button's own hue. A grey shadow under a violet
 *    button looks like dirt beneath it; the same shadow in violet looks like
 *    light coming off it. This is the single highest-value detail on the
 *    screen and costs one line.
 * 3. A hairline of white at 18% along the top edge, which is how a real
 *    surface catches light and what stops the fill looking printed on.
 * 4. A spring on press rather than an opacity change. Opacity says the app
 *    noticed; a spring says the surface moved.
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
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)

  const inactive = disabled || loading
  const gradientName = GRADIENT_FOR[variant]
  const gradient: Gradient | undefined = gradientName ? t.gradients[gradientName] : undefined
  const height = HEIGHT[size]
  const corner = CORNER[size]

  const scale = useRef(new Animated.Value(1)).current
  const spring = (toValue: number) =>
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 45, bounciness: 5 }).start()

  const tint = gradient ? gradient[0] : undefined

  const content = (
    <>
      {loading ? (
        <ActivityIndicator size="small" color={gradient ? t.colors.onBrand : t.colors.brand} />
      ) : (
        <>
          {icon}
          {label ? (
            <Text
              style={[
                styles.label,
                size === 'lg' && styles.labelLg,
                size === 'sm' && styles.labelSm,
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
      onPressIn={() => !inactive && spring(0.96)}
      onPressOut={() => spring(1)}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={[fullWidth && styles.fullWidth, style]}
    >
      <Animated.View
        style={[
          { height, borderRadius: corner, transform: [{ scale }] },
          tint && !inactive ? glow(tint, t.mode) : null,
          inactive && styles.inactive,
        ]}
      >
        {gradient ? (
          <GradientView
            colors={gradient}
            style={[styles.inner, { height, borderRadius: corner, overflow: 'hidden' }]}
          >
            {/* The lit top edge. */}
            <View style={[styles.sheen, { borderTopLeftRadius: corner, borderTopRightRadius: corner }]} />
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
      </Animated.View>
    </Pressable>
  )
}

/** Circular icon-only button — back arrows, map controls, close. */
export function IconButton({
  onPress,
  children,
  tone = 'light',
  label,
  size = 46,
  gradient,
}: {
  onPress: () => void
  children: ReactNode
  tone?: 'light' | 'dark' | 'blur'
  label: string
  size?: number
  gradient?: Gradient
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const shape = { width: size, height: size, borderRadius: size / 2 }

  const scale = useRef(new Animated.Value(1)).current
  const spring = (toValue: number) =>
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 45, bounciness: 6 }).start()

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => spring(0.92)}
      onPressOut={() => spring(1)}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
    >
      <Animated.View
        style={[
          shape,
          gradient ? glow(gradient[0], t.mode) : t.shadow.soft,
          { transform: [{ scale }] },
        ]}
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
      </Animated.View>
    </Pressable>
  )
}

/** Groups actions with consistent spacing. */
export function ButtonRow({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return <View style={styles.buttonRow}>{children}</View>
}

const makeStyles = (t: Theme) => StyleSheet.create({
  inner: { alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  /** A one-pixel-ish band of light along the top edge of a filled button. */
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  centre: { alignItems: 'center', justifyContent: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  secondary: {
    backgroundColor: t.colors.surface,
    borderWidth: 1.5,
    borderColor: t.colors.border,
  },
  inactive: { opacity: 0.42 },
  label: { fontFamily: fonts.bodySemi, fontSize: 15, letterSpacing: -0.1 },
  labelLg: { fontSize: 16.5 },
  labelSm: { fontSize: 13.5 },
  onGradient: { color: t.colors.onBrand },
  onSurface: { color: t.colors.text },
  ghostText: { color: t.colors.brand },
  iconLight: { backgroundColor: t.colors.surface },
  iconDark: { backgroundColor: t.colors.brandDeep },
  /**
   * Sits over a photograph or the camera, so it follows the mode rather than
   * the surface beneath it: a white pill with a white icon on it in dark mode
   * is how this used to disappear.
   */
  iconBlur: {
    backgroundColor:
      t.mode === 'light' ? 'rgba(255,255,255,0.94)' : 'rgba(23,20,51,0.92)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.mode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.14)',
  },
  buttonRow: { flexDirection: 'row', gap: spacing.sm },
})
