import {
  Banknote,
  DoorOpen,
  GlassWater,
  Headset,
  ShieldCheck,
  SquareParking,
  Stethoscope,
  Toilet,
  type LucideIcon,
} from 'lucide-react'
import type { HelpPointKind } from '@/types/database'

/** The same icon for each kind as the mobile app's Help screen uses. */
export const HELP_KIND_ICONS: Record<HelpPointKind, LucideIcon> = {
  gate: DoorOpen,
  help_desk: Headset,
  security: ShieldCheck,
  medical: Stethoscope,
  drinking_water: GlassWater,
  toilets: Toilet,
  parking: SquareParking,
  atm: Banknote,
}
