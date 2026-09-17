import { createElement } from 'react'
import {
  BedDouble,
  Camera,
  Flame,
  FlaskConical,
  GraduationCap,
  Landmark,
  MapPin,
  TreePine,
  Trophy,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native'

/**
 * One drawn icon per place category.
 *
 * These replace the emoji glyphs the app used to show wherever a place had no
 * photograph. Emoji render differently on every handset and read as filler; a
 * stroked icon in the app's own line weight is part of the design system, and
 * the same mark appears at 14px in a chip and 84px in a hero without changing
 * character.
 */
const ICONS: Record<string, LucideIcon> = {
  academic: GraduationCap,
  hostel: BedDouble,
  temple: Flame,
  admin: Landmark,
  sports: Trophy,
  facility: Wrench,
  heritage: Landmark,
  garden: TreePine,
  research: FlaskConical,
  photo: Camera,
}

export function categoryIconFor(category: string | null | undefined): LucideIcon {
  return (category && ICONS[category]) || MapPin
}

/** The icon itself, sized and coloured by the caller. */
export function CategoryIcon({
  category,
  size = 20,
  color,
  strokeWidth = 2.2,
}: {
  category: string | null | undefined
  size?: number
  color: string
  strokeWidth?: number
}) {
  return createElement(categoryIconFor(category), { size, color, strokeWidth })
}
