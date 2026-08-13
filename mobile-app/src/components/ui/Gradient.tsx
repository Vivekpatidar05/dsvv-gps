import { useId } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { Gradient } from '@/lib/theme'

/**
 * A gradient background, drawn with SVG.
 *
 * expo-linear-gradient would be the obvious choice, but it is native code and
 * adding it means another EAS build before anything can be seen. react-native-
 * svg is already in the installed app, renders the same thing, and lets the
 * whole visual redesign ship over the dev server immediately.
 *
 * The gradient id comes from useId because SVG defs share one document-wide
 * namespace: two cards with the same id would both paint whichever was mounted
 * last.
 */
export function GradientView({
  colors,
  style,
  children,
  /** 'diagonal' reads richer on large surfaces; 'vertical' suits thin bars. */
  direction = 'diagonal',
}: {
  colors: Gradient
  style?: ViewStyle | ViewStyle[]
  children?: React.ReactNode
  direction?: 'diagonal' | 'vertical' | 'horizontal'
}) {
  const id = `grad-${useId().replace(/[^a-zA-Z0-9]/g, '')}`

  const vector =
    direction === 'vertical'
      ? { x1: '0', y1: '0', x2: '0', y2: '1' }
      : direction === 'horizontal'
        ? { x1: '0', y1: '0', x2: '1', y2: '0' }
        : { x1: '0', y1: '0', x2: '1', y2: '1' }

  return (
    <View style={style}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={id} {...vector}>
            <Stop offset="0" stopColor={colors[0]} />
            <Stop offset="1" stopColor={colors[1]} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  )
}

/**
 * A rounded gradient tile behind an icon.
 *
 * Used everywhere a flat tinted square used to be — feature rows, list
 * thumbnails, empty states. A single colourful tile per row is what stops a
 * long list reading as grey.
 */
export function GradientTile({
  colors,
  size = 44,
  radius: cornerRadius = 14,
  children,
  style,
}: {
  colors: Gradient
  size?: number
  radius?: number
  children: React.ReactNode
  style?: ViewStyle
}) {
  return (
    <GradientView
      colors={colors}
      style={[
        {
          width: size,
          height: size,
          borderRadius: cornerRadius,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style ?? {},
      ]}
    >
      {children}
    </GradientView>
  )
}
