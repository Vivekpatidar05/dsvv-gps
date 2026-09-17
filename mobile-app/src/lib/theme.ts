/**
 * DSVV GPS design system.
 *
 * Two complete palettes — light and dark — behind one set of token names, so
 * a screen is written once and works in both. Nothing outside this file may
 * hard-code a colour: a literal hex in a component is a colour that works in
 * exactly one mode, and that is the entire class of bug this prevents.
 *
 * Obsidian and champagne surfaces follow the approved campus experience.
 * Pearl mode carries the same hierarchy onto warm paper. Category markers
 * retain their campus meaning.
 */

export type Mode = 'light' | 'dark'
export type Gradient = readonly [string, string]

/** Every gradient the app can name. */
export type GradientName =
  | 'brand'
  | 'brandSoft'
  | 'saffron'
  | 'teal'
  | 'hostel'
  | 'clay'
  | 'sky'
  | 'leaf'
  | 'violet'
  | 'rose'
  | 'night'
  | 'dawn'

// -----------------------------------------------------------------------------
// Scale
// -----------------------------------------------------------------------------

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const

/**
 * Corner radii, larger than they were.
 *
 * A 12px corner on a 350px card reads as a box with the edges taken off; 20px
 * reads as a considered shape. That single change does more for a sense of
 * quality than any amount of added colour.
 */
export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 26,
  xxl: 34,
  pill: 999,
} as const

/**
 * Playfair Display leads editorial headings; Manrope labels the interface.
 * DM Sans keeps descriptions and controls compact and readable.
 */
export const fonts = {
  display: 'PlayfairDisplay_400Regular',
  heading: 'Manrope_600SemiBold',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  bodySemi: 'DMSans_600SemiBold',
  bodyBold: 'DMSans_700Bold',
} as const

/**
 * The type scale.
 *
 * Negative tracking on large text, positive on small uppercase labels. Both
 * are what stop type looking defaulted: headings at stock spacing look loose,
 * uppercase at stock spacing looks cramped.
 */
export const type = {
  display: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.7 },
  h1: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  h2: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  h3: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, letterSpacing: -0.15 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 23 },
  bodyMd: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  smallMd: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.body, fontSize: 11.5, lineHeight: 16 },
  label: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 17 },
  overline: {
    fontFamily: fonts.bodyBold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  },
} as const

// -----------------------------------------------------------------------------
// Palettes
// -----------------------------------------------------------------------------

export interface Palette {
  /** Page ground. */
  bg: string
  /** Cards and sheets on the ground. */
  surface: string
  /** A surface nested inside another — inputs, inner panels. */
  surfaceAlt: string
  /** Recessed areas: a switch track, a skeleton block. */
  sunken: string
  /** A sheet floating over content — bottom cards, menus. */
  raised: string

  text: string
  textMuted: string
  textSubtle: string
  /** Text and icons on a brand, accent or photo fill. Contrasts with the primary action fill. */
  onBrand: string

  border: string
  borderStrong: string

  brand: string
  brandDeep: string
  brandSoft: string

  accent: string
  accentSoft: string

  success: string
  successSoft: string
  warning: string
  warningSoft: string
  danger: string
  dangerSoft: string
  info: string
  infoSoft: string

  /** Literal white and black, for text over photographs and for scrims. */
  white: string
  black: string
  /** Wash laid over a photograph so text stays readable on it. */
  scrim: string
  /** Full-screen dim behind a modal. */
  backdrop: string
}

const LIGHT: Palette = {
  bg: '#F8F5EE',
  surface: '#FFFDF8',
  surfaceAlt: '#EDE8DD',
  sunken: '#E0DCCC',
  raised: '#FFFDF8',

  text: '#282D24',
  textMuted: '#74776B',
  textSubtle: '#74776B',
  onBrand: '#FFFDF8',

  border: '#E0DCCC',
  borderStrong: '#C8BEA9',

  brand: '#8C682C',
  brandDeep: '#694D23',
  brandSoft: '#EDE8DD',

  accent: '#8C682C',
  accentSoft: '#F0E8D9',

  success: '#0F7A5F',
  successSoft: '#DEF1EA',
  warning: '#B26A00',
  warningSoft: '#FBEDD6',
  danger: '#B23B2E',
  dangerSoft: '#F9E0DC',
  info: '#1A5FA8',
  infoSoft: '#DFEAF7',

  white: '#FFFDF8',
  black: '#0B0918',
  scrim: 'rgba(11,9,24,0.55)',
  backdrop: 'rgba(11,9,24,0.6)',
}

/**
 * Dark is not an inversion.
 *
 * The ground is warm charcoal rather than black — it belongs to the same hue
 * family as the brand, and true black beside a coloured card reads as a
 * rendering fault on an OLED screen. Surfaces get lighter as they come
 * forward, which is how depth is expressed here: shadows are all but invisible
 * on a dark ground, so elevation is carried by surface value and a hairline.
 */
const DARK: Palette = {
  bg: '#151614',
  surface: '#20221E',
  surfaceAlt: '#292C25',
  sunken: '#191B16',
  raised: '#30332B',

  text: '#F2F0E8',
  textMuted: '#A2A79A',
  textSubtle: '#A2A79A',
  onBrand: '#282013',

  border: '#363A2F',
  borderStrong: '#5D604F',

  brand: '#D9BB82',
  brandDeep: '#AD8E56',
  brandSoft: '#2C291F',

  accent: '#D9BB82',
  accentSoft: '#2C291F',

  success: '#3FBE9C',
  successSoft: '#0F3229',
  warning: '#E5B155',
  warningSoft: '#332912',
  danger: '#DE8B76',
  dangerSoft: '#381E1A',
  info: '#61A2DC',
  infoSoft: '#132845',

  white: '#FFFDF8',
  black: '#000000',
  scrim: 'rgba(4,3,12,0.62)',
  backdrop: 'rgba(4,3,12,0.72)',
}

// -----------------------------------------------------------------------------
// Category identity
// -----------------------------------------------------------------------------

/** Marker colours, lifted in dark mode so they hold against a near-black ground. */
const CATEGORY_COLORS: Record<Mode, Record<string, string>> = {
  light: {
    academic: '#0F7A5F',
    hostel: '#C97C12',
    temple: '#B23B2E',
    admin: '#1A5FA8',
    sports: '#3E8E4E',
    facility: '#3A2FA0',
    heritage: '#E8760C',
    garden: '#3E8E4E',
    research: '#0F7A5F',
    photo: '#3A2FA0',
  },
  dark: {
    academic: '#3FBE9C',
    hostel: '#E5B155',
    temple: '#DE8B76',
    admin: '#61A2DC',
    sports: '#79C089',
    facility: '#9186DC',
    heritage: '#D9BB82',
    garden: '#79C089',
    research: '#3FBE9C',
    photo: '#9186DC',
  },
}

/**
 * Two-stop gradients.
 *
 * Each pair runs light to dark within one hue so white text sits legibly on
 * any of them, in either mode. The hues are the ones PROJECT-SPEC.md assigns
 * to categories, so a colour means the same thing on the map, on this card and
 * on the printed gate board.
 *
 * They are deliberately close-toned rather than showy: a gradient's job here
 * is to keep a filled surface from looking like flat printed colour, not to
 * be noticed as a gradient.
 */
const GRADIENTS: Record<Mode, Record<GradientName, Gradient>> = {
  light: {
    brand: ['#8C682C', '#8C682C'],
    brandSoft: ['#A17D40', '#8C682C'],
    saffron: ['#F2941F', '#D06A05'],
    teal: ['#14957A', '#0B6B52'],
    hostel: ['#E0A02E', '#B06B0D'],
    clay: ['#C4543F', '#962E24'],
    sky: ['#2E77C4', '#164F8C'],
    leaf: ['#4FA05F', '#2E7842'],
    violet: ['#5A4BC0', '#332A85'],
    rose: ['#C4547F', '#93305A'],
    night: ['#35392C', '#694D23'],
    dawn: ['#E0873C', '#8B4DD6'],
  },
  dark: {
    brand: ['#D9BB82', '#D9BB82'],
    brandSoft: ['#E2C999', '#C1A268'],
    saffron: ['#D9BB82', '#C07A12'],
    teal: ['#1BA88A', '#0E7B5E'],
    hostel: ['#E5AC46', '#B87A1C'],
    clay: ['#D06B54', '#A03C2E'],
    sky: ['#4A8CD4', '#1E5E9E'],
    leaf: ['#5EB070', '#357F4C'],
    violet: ['#6D5ED6', '#3E3392'],
    rose: ['#D06B92', '#A03E68'],
    night: ['#2C291F', '#1C1F18'],
    dawn: ['#E0873C', '#7A44C0'],
  },
}

/** Obsidian header field with restrained champagne lighting. */
export const MESH: Record<Mode, { base: Gradient; blooms: string[] }> = {
  light: {
    base: ['#39372D', '#20221E'],
    blooms: ['#716044', '#B89350'],
  },
  dark: {
    base: ['#292C25', '#151614'],
    blooms: ['#514A37', '#967039'],
  },
}

/** Category to gradient — the same mapping as the marker colours. */
const CATEGORY_GRADIENTS: Record<Mode, Record<string, Gradient>> = {
  light: {
    academic: GRADIENTS.light.teal,
    hostel: GRADIENTS.light.hostel,
    temple: GRADIENTS.light.clay,
    admin: GRADIENTS.light.sky,
    sports: GRADIENTS.light.leaf,
    facility: GRADIENTS.light.violet,
    heritage: GRADIENTS.light.saffron,
    garden: GRADIENTS.light.leaf,
    research: GRADIENTS.light.teal,
    photo: GRADIENTS.light.violet,
  },
  dark: {
    academic: GRADIENTS.dark.teal,
    hostel: GRADIENTS.dark.hostel,
    temple: GRADIENTS.dark.clay,
    admin: GRADIENTS.dark.sky,
    sports: GRADIENTS.dark.leaf,
    facility: GRADIENTS.dark.violet,
    heritage: GRADIENTS.dark.saffron,
    garden: GRADIENTS.dark.leaf,
    research: GRADIENTS.dark.teal,
    photo: GRADIENTS.dark.violet,
  },
}

// -----------------------------------------------------------------------------
// Elevation
// -----------------------------------------------------------------------------

export interface Elevation {
  /** A card resting on the page. */
  soft: object
  /** A sheet floating above content. */
  lift: object
  /** The one element that should dominate its screen. */
  hero: object
}

/**
 * Shadows carry elevation in light mode and almost nothing in dark, where the
 * surface ramp does that job. Rather than branch at every call site, the dark
 * set keeps the same keys and reduces to a near-ambient shadow, so a component
 * writes `t.shadow.soft` and gets whatever is right for the mode.
 */
const ELEVATION: Record<Mode, Elevation> = {
  light: {
    soft: {
      shadowColor: '#282D24',
      shadowOpacity: 0.04,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 1,
    },
    lift: {
      shadowColor: '#282D24',
      shadowOpacity: 0.13,
      shadowRadius: 28,
      shadowOffset: { width: 0, height: 12 },
      elevation: 9,
    },
    hero: {
      shadowColor: '#282D24',
      shadowOpacity: 0.2,
      shadowRadius: 40,
      shadowOffset: { width: 0, height: 18 },
      elevation: 16,
    },
  },
  dark: {
    soft: {
      shadowColor: '#000000',
      shadowOpacity: 0.4,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 5 },
      elevation: 3,
    },
    lift: {
      shadowColor: '#000000',
      shadowOpacity: 0.55,
      shadowRadius: 26,
      shadowOffset: { width: 0, height: 12 },
      elevation: 9,
    },
    hero: {
      shadowColor: '#000000',
      shadowOpacity: 0.7,
      shadowRadius: 38,
      shadowOffset: { width: 0, height: 18 },
      elevation: 16,
    },
  },
}

/**
 * A shadow tinted with the element's own colour.
 *
 * A neutral grey shadow under a coloured button reads as dirt; the same shadow
 * in the button's own hue reads as the surface being lit. Kept restrained —
 * a strong coloured halo under every tinted element is the thing that makes an
 * interface look decorated rather than designed, so this is a tint on a
 * shadow, not a glow effect.
 */
export function glow(colour: string, mode: Mode): object {
  return {
    shadowColor: colour,
    shadowOpacity: mode === 'light' ? 0.22 : 0.34,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  }
}

// -----------------------------------------------------------------------------
// Theme
// -----------------------------------------------------------------------------

export interface Theme {
  mode: Mode
  colors: Palette
  gradients: Record<GradientName, Gradient>
  shadow: Elevation
  /** Marker colour for a category, already correct for the mode. */
  categoryColor: (category: string | null | undefined) => string
  /** Gradient for a category, already correct for the mode. */
  categoryGradient: (category: string | null | undefined) => Gradient
  /** A faint wash of the category colour, for chips and icon backgrounds. */
  categoryTint: (category: string | null | undefined) => string
  /** Tourist spots are saffron and photo spots violet, per the spec. */
  spotColor: string
  photoColor: string
}

function makeTheme(mode: Mode): Theme {
  const colors = mode === 'light' ? LIGHT : DARK
  const markers = CATEGORY_COLORS[mode]
  const catGradients = CATEGORY_GRADIENTS[mode]
  const gradients = GRADIENTS[mode]

  return {
    mode,
    colors,
    gradients,
    shadow: ELEVATION[mode],
    categoryColor: (category) => (category && markers[category]) || colors.textMuted,
    categoryGradient: (category) => (category && catGradients[category]) || gradients.brand,
    categoryTint: (category) => {
      const base = (category && markers[category]) || colors.textMuted
      // Two hex digits of alpha: a wash in light mode, a glow in dark.
      return `${base}${mode === 'light' ? '1A' : '2E'}`
    },
    spotColor: colors.accent,
    photoColor: mode === 'light' ? '#3A2FA0' : '#A08BF0',
  }
}

export const lightTheme = makeTheme('light')
export const darkTheme = makeTheme('dark')

export function themeFor(mode: Mode): Theme {
  return mode === 'light' ? lightTheme : darkTheme
}

/**
 * Marker colour resolved outside a React tree — `fetchPlaces` builds
 * `Place.color` before any component renders. Anything on screen should use
 * `theme.categoryColor` instead so it repaints with the mode; this is only the
 * fallback carried on the record itself.
 */
export function markerColorFor(category: string | null | undefined): string {
  return lightTheme.categoryColor(category)
}

export const touristSpotColor = LIGHT.accent
export const photoSpotColor = '#3A2FA0'
