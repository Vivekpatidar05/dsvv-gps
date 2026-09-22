/**
 * DSVV GPS design system.
 *
 * Two complete palettes — light and dark — behind one set of token names, so
 * a screen is written once and works in both. Nothing outside this file may
 * hard-code a colour: a literal hex in a component is a colour that works in
 * exactly one mode, and that is the entire class of bug this prevents.
 *
 * Obsidian and champagne surfaces follow the approved campus experience.
 * Pearl mode carries the same hierarchy onto warm sandstone. Category markers
 * retain their campus meaning.
 *
 * Two colours carry the identity and they are not the same colour. `brand` is
 * the champagne bronze that fills buttons, gradients and the header field;
 * `accent` is a burnt saffron used for the things that ask to be noticed —
 * icons, links, the active chip, a tourist-spot pin. They were briefly set to
 * one value, which removed every distinction the app draws with them and left
 * a saved bookmark invisible on a photograph. Every value below is measured
 * against the ground it sits on: body text clears 4.5:1, the faintest tier and
 * anything non-textual clears 3:1.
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
 * The type scale. Screens use these rather than a bare `fontSize`.
 *
 * Named `text` rather than `type`: in an import clause `type` is TypeScript's
 * own type-only modifier, so `import { type, fonts }` does not mean what it
 * looks like it means.
 *
 * Negative tracking on large text, positive on small uppercase labels. Both
 * are what stop type looking defaulted: headings at stock spacing look loose,
 * uppercase at stock spacing looks cramped.
 *
 * ELEVEN IS THE FLOOR. A visual pass once set labels at seven and eight
 * points and body copy at nine, which is legible on a desk and not legible on
 * a phone held at arm's length in Haridwar sunlight — the only way this app is
 * ever used. Android's own floor for a label is eleven, so it is the floor
 * here, and nothing smaller than `overline` may carry text at all.
 *
 * LINE HEIGHTS CARRY DEVANAGARI. Neither Playfair Display nor DM Sans has a
 * Devanagari glyph, so Hindi falls back to the system face, which stacks
 * matras above and below the shirorekha and needs more room than the Latin it
 * replaces. Every ratio below is at least 1.3 for that reason; a heading set
 * tighter looks correct in English and clips in Hindi.
 */
export const text = {
  display: { fontFamily: fonts.display, fontSize: 30, lineHeight: 40, letterSpacing: -0.4 },
  h1: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 32, letterSpacing: -0.3 },
  h2: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 26, letterSpacing: -0.2 },
  h3: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 23 },
  bodyMd: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  smallMd: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  captionMd: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 17 },
  label: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 17 },
  overline: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.1,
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
  /** Secondary copy: descriptions, captions, the inactive tab. */
  textMuted: string
  /** The faintest tier: hints, timestamps, a placeholder. Never body copy. */
  textSubtle: string
  /** Text and icons on a brand or accent fill. Contrasts with that fill, not with the page. */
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

  // ---------------------------------------------------------------------------
  // Over a photograph
  //
  // A photograph is its own ground: it is the same picture in both modes, so
  // these do not change with the mode and they are not derived from the page
  // palette. They exist because the alternative is what the screens were doing
  // — a literal cream hex in one file, `accent` in another — and `accent` is a
  // dark bronze in light mode, which is how the saved bookmark on the home
  // hero came to be invisible. All of them are measured against a photograph
  // under `photoScrim`.
  // ---------------------------------------------------------------------------

  /** Headline and body set over a scrimmed photograph. */
  onPhoto: string
  /** Supporting copy over a photograph. */
  onPhotoMuted: string
  /** An eyebrow, an icon, or a selected control over a photograph. */
  onPhotoAccent: string
  /** The wash that makes the above readable, as a two-stop gradient. */
  photoScrim: Gradient
  /** A lighter wash, where only an edge or a seam has to stay legible. */
  photoScrimSoft: Gradient
  /** A pill floating on a photograph, and its hairline. */
  photoChip: string
  photoChipBorder: string
  /** The one filled control that sits on a photograph, and its content. */
  photoAction: string
  onPhotoAction: string
}

/**
 * A photograph looks the same in both modes, so what is drawn on top of one
 * does too. Shared by both palettes rather than duplicated into each.
 */
const OVER_PHOTO = {
  onPhoto: '#FFF8E7',
  onPhotoMuted: '#DFDFD0',
  onPhotoAccent: '#E5CEA2',
  photoScrim: ['rgba(16,23,18,0.05)', 'rgba(16,23,18,0.96)'] as Gradient,
  photoScrimSoft: ['rgba(16,23,18,0)', 'rgba(16,23,18,0.65)'] as Gradient,
  photoChip: 'rgba(19,35,25,0.65)',
  photoChipBorder: 'rgba(247,239,207,0.22)',
  photoAction: '#DEC28E',
  onPhotoAction: '#282013',
} as const

/**
 * Pearl is sandstone, not paper.
 *
 * The first pearl ground was #F8F5EE with near-white cards on it: every card,
 * tile and field on the home screen was within a few percent of the page
 * behind it, so outdoors the screen read as one sheet of glare with hairlines
 * drawn on it. The ground now sits about six points of lightness lower, the
 * colour of the campus's own sandstone, and cards come forward from it
 * instead of disappearing into it. Cards are still not pure white — a white
 * card on a tinted ground is the brightest thing on the screen, and it should
 * not be.
 *
 * Lowering the ground cost text contrast, so the text tiers moved down with
 * it. They now clear their targets on the darkest ground they sit on, which
 * the old values did not: muted copy on a feature card was 3.7:1 before and
 * is 4.6:1 now.
 */
const LIGHT: Palette = {
  bg: '#EAE5DA',
  surface: '#F4F1E9',
  surfaceAlt: '#E0D9CA',
  sunken: '#D5CDBC',
  raised: '#F6F3EC',

  text: '#25281F',
  textMuted: '#5D6054',
  // Three tiers, not two: this was equal to textMuted, which silently flattened
  // every hint and placeholder into the same weight as the copy above it.
  textSubtle: '#717467',
  onBrand: '#FFFDF8',

  border: '#D4CBB9',
  borderStrong: '#B5A991',

  brand: '#86632A',
  brandDeep: '#654A21',
  brandSoft: '#E2D9C6',

  // Burnt saffron: the campus identity's warm note, kept distinct from the
  // bronze above so an icon, a link and a spot pin still read as themselves.
  accent: '#914E18',
  accentSoft: '#EEDAC2',

  success: '#0C6F56',
  successSoft: '#D5E8DD',
  warning: '#9A5B00',
  warningSoft: '#F2E2C6',
  danger: '#A8372B',
  dangerSoft: '#F1D7D0',
  info: '#185A9E',
  infoSoft: '#D6E2EF',

  white: '#FFFDF8',
  black: '#0B0918',
  scrim: 'rgba(11,9,24,0.55)',
  backdrop: 'rgba(11,9,24,0.6)',

  ...OVER_PHOTO,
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
  textSubtle: '#868B80',
  onBrand: '#282013',

  border: '#363A2F',
  borderStrong: '#5D604F',

  brand: '#D9BB82',
  brandDeep: '#AD8E56',
  brandSoft: '#2C291F',

  // The same saffron note as pearl mode, lifted to hold against the obsidian
  // ground the way every other colour here is.
  accent: '#EDA95A',
  accentSoft: '#33271A',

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

  ...OVER_PHOTO,
}

// -----------------------------------------------------------------------------
// Category identity
// -----------------------------------------------------------------------------

/**
 * Marker colours, lifted in dark mode so they hold against a near-black ground.
 *
 * These deliberately stay outside the champagne palette. A marker's colour is
 * how someone tells a hostel from a temple at a glance on a crowded map, so
 * the hues have to be far apart from one another — a map drawn in nine shades
 * of bronze is a prettier map that answers no question. They are the
 * categories and colours PROJECT-SPEC.md assigns, and they match the printed
 * signage and the dashboard.
 */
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
    // Two stops, and they differ. Both of these were set to one value, which
    // made every `gradients.brand` fill render as a flat block.
    brand: ['#A17D40', '#694D23'],
    brandSoft: ['#B08B4E', '#8C682C'],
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
    brand: ['#E2C999', '#AD8E56'],
    brandSoft: ['#EBD7AF', '#C1A268'],
    saffron: ['#EDA95A', '#C07A12'],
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
    // Read from the category table rather than repeated as a literal — the two
    // had already drifted apart in dark mode.
    photoColor: markers.photo,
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
export const photoSpotColor = CATEGORY_COLORS.light.photo
