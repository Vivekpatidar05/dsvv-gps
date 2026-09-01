import { useId, type ReactNode } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { MESH } from '@/lib/theme'
import { useTheme } from '@/lib/ThemeContext'

/**
 * The header field.
 *
 * A deep indigo gradient with two soft lights laid over it: a lift of the
 * brand hue behind the title, and one warm saffron glow low on the right. The
 * light is what keeps a large filled panel from reading as a flat rectangle —
 * but two sources, not four, because a header should look lit rather than
 * coloured in.
 *
 * Drawn in SVG rather than with a native gradient library so it costs no
 * additional native dependency, and so the disc positions are ordinary numbers
 * that can be nudged.
 *
 * Each disc is placed as a fraction of the panel, so the composition holds at
 * any width from a small phone to a tablet.
 */
const BLOOMS = [
  { cx: 0.1, cy: 0.02, rx: 0.85, ry: 0.95, opacity: 0.75 },
  { cx: 0.92, cy: 1.02, rx: 0.62, ry: 0.7, opacity: 0.5 },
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
