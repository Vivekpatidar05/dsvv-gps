/**
 * DSVV GPS design system.
 *
 * Two complete palettes — light and dark — behind one set of token names, so
 * a screen is written once and works in both. Nothing outside this file may
 * hard-code a colour: a literal hex in a component is a colour that works in
 * exactly one mode, and that is the entire class of bug this prevents.
 *
 * The identity colours (indigo, saffron, and the category markers) come from
 * PROJECT-SPEC.md and match the admin dashboard and the printed signage. What
 * changes per mode is everything around them — grounds, surfaces, text and
 * borders — plus a lift applied to the identity colours themselves, because a
 * hue that reads as rich on white reads as mud on near-black.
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
 * Sora for anything the eye lands on first, Manrope for everything read at
 * length. Sora is wide and geometric, which gives headings and numbers
 * presence at large sizes; Manrope stays legible at 11px on a phone held at
 * arm's length in sunlight, which Sora does not.
 */
export const fonts = {
  display: 'Sora_700Bold',
  heading: 'Sora_600SemiBold',
  body: 'Manrope_400Regular',
  bodyMedium: 'Manrope_500Medium',
  bodySemi: 'Manrope_600SemiBold',
  bodyBold: 'Manrope_700Bold',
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
  /** Text and icons on a brand, accent or photo fill. Always light. */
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
  bg: '#F2F2F9',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F7FC',
  sunken: '#E9E8F3',
  raised: '#FFFFFF',

  text: '#12102B',
  textMuted: '#6B6785',
  textSubtle: '#9793AC',
  onBrand: '#FFFFFF',

  border: '#E6E4F0',
  borderStrong: '#D4D1E4',

  brand: '#3A2FA0',
  brandDeep: '#241E5C',
  brandSoft: '#EBE9F8',

  accent: '#E8760C',
  accentSoft: '#FFF1E2',

  success: '#0F7A5F',
  successSoft: '#DEF1EA',
  warning: '#B26A00',
  warningSoft: '#FBEDD6',
  danger: '#B23B2E',
  dangerSoft: '#F9E0DC',
  info: '#1A5FA8',
  infoSoft: '#DFEAF7',

  white: '#FFFFFF',
  black: '#0B0918',
  scrim: 'rgba(11,9,24,0.55)',
  backdrop: 'rgba(11,9,24,0.6)',
}

/**
 * Dark is not an inversion.
 *
 * The ground is a deep indigo rather than black — it belongs to the same hue
 * family as the brand, and true black beside a coloured card reads as a
 * rendering fault on an OLED screen. Surfaces get lighter as they come
 * forward, which is how depth is expressed here: shadows are all but invisible
 * on a dark ground, so elevation is carried by surface value and a hairline.
 */
const DARK: Palette = {
  bg: '#0C0A1C',
  surface: '#171433',
  surfaceAlt: '#1E1A40',
  sunken: '#110E28',
  raised: '#211C4A',

  text: '#F3F1FF',
  textMuted: '#A9A4C8',
  textSubtle: '#7C7799',
  onBrand: '#FFFFFF',

  border: '#292352',
  borderStrong: '#3A3470',

  brand: '#8B7BFF',
  brandDeep: '#4B3FC4',
  brandSoft: '#231E4E',

  accent: '#FFA23A',
  accentSoft: '#38271A',

  success: '#2ED0A8',
  successSoft: '#0F3229',
  warning: '#F9C24A',
  warningSoft: '#352A12',
  danger: '#F58A72',
  dangerSoft: '#3A1D19',
  info: '#5CACF0',
  infoSoft: '#12294A',

  white: '#FFFFFF',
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
    academic: '#2ED0A8',
    hostel: '#F9C24A',
    temple: '#F58A72',
    admin: '#5CACF0',
    sports: '#7FD293',
    facility: '#A08BF0',
    heritage: '#FFA23A',
    garden: '#7FD293',
    research: '#2ED0A8',
    photo: '#A08BF0',
  },
}

/**
 * Two-stop gradients.
 *
 * Every surface that carries meaning is painted with one rather than a flat
 * fill — a screen of flat cards gives the eye nothing to hold. Each pair runs
 * light to dark within one hue so white text sits legibly on any of them, in
 * either mode.
 */
const GRADIENTS: Record<Mode, Record<GradientName, Gradient>> = {
  light: {
    brand: ['#5B4EE0', '#2A2270'],
    brandSoft: ['#7A6CF5', '#4B3FC4'],
    saffron: ['#FFB055', '#E06A00'],
    teal: ['#3FE0BA', '#0B7157'],
    hostel: ['#FFD166', '#C97C12'],
    clay: ['#FF9C82', '#A63327'],
    sky: ['#6EBAF7', '#12569C'],
    leaf: ['#8FE0A2', '#357F44'],
    violet: ['#B49CFF', '#4B3FC4'],
    rose: ['#FF9DBE', '#C22F68'],
    night: ['#2F2960', '#141130'],
    dawn: ['#FF9A6B', '#8B4DD6'],
  },
  dark: {
    brand: ['#7A6CF5', '#3A2FA0'],
    brandSoft: ['#8B7BFF', '#5B4EE0'],
    saffron: ['#FFB055', '#D96C0A'],
    teal: ['#4CE8C4', '#12876A'],
    hostel: ['#FFD97A', '#C9871F'],
    clay: ['#FFA894', '#B8483A'],
    sky: ['#7CC6FF', '#1E6BB8'],
    leaf: ['#9BE8AD', '#3F9A52'],
    violet: ['#C0AAFF', '#5B4EE0'],
    rose: ['#FFAECB', '#D14A7E'],
    night: ['#241F52', '#0E0B24'],
    dawn: ['#FF9A6B', '#8B4DD6'],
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

/** Emoji stand-ins, used only where a place has no photograph of its own. */
export const categoryGlyphs: Record<string, string> = {
  academic: '🏛️',
  hostel: '🏠',
  temple: '🔥',
  admin: '🏢',
  sports: '🏟️',
  facility: '🧰',
  heritage: '🏺',
  garden: '🌳',
  research: '🔬',
  photo: '📷',
}

export function glyphFor(category: string | null | undefined): string {
  return (category && categoryGlyphs[category]) || '📍'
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
      shadowColor: '#1B1640',
      shadowOpacity: 0.07,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    lift: {
      shadowColor: '#1B1640',
      shadowOpacity: 0.13,
      shadowRadius: 28,
      shadowOffset: { width: 0, height: 12 },
      elevation: 9,
    },
    hero: {
      shadowColor: '#1B1640',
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
 * This is the detail that separates a filled button which looks placed on the
 * screen from one that looks lit. A neutral grey shadow under a violet button
 * reads as dirt; the same shadow in violet reads as glow.
 */
export function glow(colour: string, mode: Mode): object {
  return {
    shadowColor: colour,
    shadowOpacity: mode === 'light' ? 0.34 : 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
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
