import { View, StyleSheet } from 'react-native'
import {
  ArrowUp,
  CornerDownLeft,
  CornerDownRight,
  Flag,
  RotateCcw,
  Undo2,
} from 'lucide-react-native'
import { radius } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

/**
 * Turns Mapbox's maneuver type and modifier into an arrow.
 *
 * A glanceable arrow is the whole point of a navigation banner — someone
 * walking looks at it for a fraction of a second, and a shape registers faster
 * than a sentence does.
 */
export function ManeuverIcon({
  type,
  modifier,
  size = 26,
  color: colorProp,
}: {
  type: string
  modifier: string
  size?: number
  color?: string
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const color = colorProp ?? t.colors.onBrand

  if (type === 'arrive') return <Flag size={size} color={color} />
  if (type === 'depart') return <ArrowUp size={size} color={color} />

  if (modifier.includes('uturn')) return <RotateCcw size={size} color={color} />
  if (modifier.includes('sharp left')) return <Undo2 size={size} color={color} />
  if (modifier.includes('left')) return <CornerDownLeft size={size} color={color} />
  if (modifier.includes('right')) return <CornerDownRight size={size} color={color} />

  return <ArrowUp size={size} color={color} />
}

export function ManeuverBadge({ type, modifier }: { type: string; modifier: string }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.badge}>
      <ManeuverIcon type={type} modifier={modifier} />
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  badge: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
