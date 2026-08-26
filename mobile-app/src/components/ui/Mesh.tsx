import { useId, type ReactNode } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { MESH } from '@/lib/theme'
import { useTheme } from '@/lib/ThemeContext'

/**
 * The Aurora header.
 *
 * A base gradient with four coloured discs bled over it, each fading to
 * nothing at its own edge. That overlap is the entire point: a two-stop
 * gradient is a coloured rectangle and reads as a header, whereas four hues
 * meeting produces areas of colour that belong to no single stop and reads as
 * a surface with light on it.
 *
 * Drawn in SVG rather than with a native gradient library so it costs no
 * additional native dependency, and so the disc positions are ordinary numbers
 * that can be nudged.
 *
 * Each disc is placed as a fraction of the panel, so the composition holds at
 * any width from a small phone to a tablet.
 */
const BLOOMS = [
  { cx: 0.08, cy: 0.04, rx: 0.78, ry: 0.92, opacity: 0.95 },
  { cx: 0.96, cy: 0.0, rx: 0.66, ry: 0.78, opacity: 0.85 },
  { cx: 0.74, cy: 1.02, rx: 0.72, ry: 0.72, opacity: 0.8 },
  { cx: 0.16, cy: 1.06, rx: 0.6, ry: 0.62, opacity: 0.6 },
]

export function MeshGradient({
  style,
  children,
}: {
  style?: ViewStyle | ViewStyle[]
  children?: ReactNode
}) {
  const t = useTheme()
  const mesh = MESH[t.mode]

  // SVG defs share one document-wide namespace, so two meshes on one screen
  // would otherwise both paint whichever mounted last.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')

  return (
    <View style={style}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={`base${uid}`} x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor={mesh.base[0]} />
            <Stop offset="1" stopColor={mesh.base[1]} />
          </LinearGradient>

          {mesh.blooms.map((colour, index) => (
            <RadialGradient key={colour} id={`bloom${index}${uid}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colour} stopOpacity="1" />
              <Stop offset="0.55" stopColor={colour} stopOpacity="0.45" />
              <Stop offset="1" stopColor={colour} stopOpacity="0" />
            </RadialGradient>
          ))}
        </Defs>

        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#base${uid})`} />

        {mesh.blooms.map((colour, index) => {
          const bloom = BLOOMS[index]
          return (
            <Ellipse
              key={colour}
              cx={`${bloom.cx * 100}%`}
              cy={`${bloom.cy * 100}%`}
              rx={`${bloom.rx * 100}%`}
              ry={`${bloom.ry * 100}%`}
              fill={`url(#bloom${index}${uid})`}
              opacity={bloom.opacity}
            />
          )
        })}
      </Svg>
      {children}
    </View>
  )
}
