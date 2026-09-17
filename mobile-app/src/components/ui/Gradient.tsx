import { useId } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { Gradient } from '@/lib/theme'

/**
 * Split a colour into the two things SVG wants for a gradient stop.
 *
 * SVG keeps a stop's colour and its opacity in separate attributes, so
 * `stopColor="rgba(23,20,50,0)"` is read for its three channels and the alpha
 * is dropped without complaint. Both ends of a fade then paint at full opacity
 * and the gradient renders as a solid bar — which is what the detail header's
 * scrim was doing: an opaque slab over the bottom 130 points of every hero
 * photograph, indistinguishable from the photo failing to fill its frame.
 */
function splitStop(colour: string): { color: string; opacity: number } {
  const value = colour.trim()

  const rgba = /^rgba\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)[\s,/]+([\d.]+)\s*\)$/i.exec(value)
  if (rgba) {
    return {
      color: `rgb(${rgba[1]},${rgba[2]},${rgba[3]})`,
      opacity: Math.min(1, Math.max(0, Number(rgba[4]))),
    }
  }

  // #rrggbbaa, the other way a translucent colour reaches here.
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(value)
  if (hex) return { color: `#${hex[1]}`, opacity: parseInt(hex[2], 16) / 255 }

  return { color: value, opacity: 1 }
}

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

  const from = splitStop(colors[0])
  const to = splitStop(colors[1])

  const vector =
    direction === 'vertical'
      ? { x1: '0', y1: '0', x2: '0', y2: '1' }
      : direction === 'horizontal'
        ? { x1: '0', y1: '0', x2: '1', y2: '0' }
        : { x1: '0', y1: '0', x2: '1', y2: '1' }

  return (
    <View style={style}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={id} {...vector}>
            <Stop offset="0" stopColor={from.color} stopOpacity={from.opacity} />
            <Stop offset="1" stopColor={to.color} stopOpacity={to.opacity} />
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
