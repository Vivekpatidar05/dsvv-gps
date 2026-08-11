/**
 * DSVV GPS design system for the mobile app.
 *
 * These values are the same table as the admin dashboard's src/index.css and
 * PROJECT-SPEC.md. Keep all three in step — a colour that drifts here shows up
 * as a marker that does not match the printed signage or the dashboard.
 *
 * React Native has no CSS custom properties, so the tokens are plain constants
 * consumed by StyleSheet. That keeps the app free of an extra styling
 * toolchain, which matters more here than on the web: every added build step is
 * another thing that can break a native build.
 */

export const colors = {
  indigo: '#241E5C',
  indigo2: '#3A2FA0',
  saffron: '#E8760C',
  saffronLight: '#FFF2E4',

  teal: '#0F7A5F',
  clay: '#B23B2E',
  sky: '#1A5FA8',
  leaf: '#3E8E4E',
  hostel: '#C97C12',

  paper: '#F4F3EF',
  line: '#E4E2DC',
  ink: '#171432',
  muted: '#78748C',
  white: '#FFFFFF',
} as const

/** Category to marker colour, matching the dashboard and the map legend. */
export const buildingCategoryColors: Record<string, string> = {
  academic: colors.teal,
  hostel: colors.hostel,
  temple: colors.clay,
  admin: colors.sky,
  sports: colors.leaf,
  facility: colors.indigo2,
}

/** Every tourist spot is saffron, per the design system. */
export const touristSpotColor = colors.saffron

/** Photo spots have no colour in the spec; indigo is the unused brand colour. */
export const photoSpotColor = colors.indigo

export function markerColorFor(category: string): string {
  return buildingCategoryColors[category] ?? colors.muted
}

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const

/**
 * Outfit for headings and numbers, Inter for body — loaded in the root layout.
 * The keys here are the family names those fonts register under.
 */
export const fonts = {
  heading: 'Outfit_600SemiBold',
  headingRegular: 'Outfit_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
} as const

export const shadow = {
  soft: {
    shadowColor: colors.ink,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  lift: {
    shadowColor: colors.ink,
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
} as const
