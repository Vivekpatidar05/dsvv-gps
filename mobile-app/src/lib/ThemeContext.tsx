import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SystemUI from 'expo-system-ui'
import { themeFor, type Mode, type Theme } from './theme'

const KEY = 'dsvv-gps.appearance'

/** What the visitor chose, which is not the same as what is on screen. */
export type Preference = 'system' | 'light' | 'dark'

interface Appearance {
  theme: Theme
  /** The mode actually being drawn. */
  mode: Mode
  /** The visitor's choice, including "follow the phone". */
  preference: Preference
  setPreference: (preference: Preference) => void
  /** Light → dark → light. What the header button does. */
  toggle: () => void
}

const AppearanceContext = createContext<Appearance | null>(null)

/**
 * Light and dark for the whole app.
 *
 * Defaults to following the phone rather than forcing a mode: someone who has
 * set their handset to dark for the evening expects every app to comply, and a
 * campus guide is most used walking around after dark. The explicit choice is
 * remembered, so a visitor who overrides it keeps that override.
 *
 * The stored preference is read asynchronously. Until it arrives the phone's
 * own setting is used, which is the correct answer for most visitors and means
 * there is no flash of the wrong theme for the rest.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const [preference, setPreferenceState] = useState<Preference>('system')

  useEffect(() => {
    let cancelled = false
    AsyncStorage.getItem(KEY)
      .then((stored) => {
        if (cancelled) return
        if (stored === 'light' || stored === 'dark' || stored === 'system') {
          setPreferenceState(stored)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const mode: Mode =
    preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference

  const theme = useMemo(() => themeFor(mode), [mode])

  // The window behind the React root. Without this the system paints white
  // during a screen transition, which flashes on every navigation in dark mode.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => undefined)
  }, [theme.colors.bg])

  const setPreference = useCallback((next: Preference) => {
    setPreferenceState(next)
    AsyncStorage.setItem(KEY, next).catch(() => undefined)
  }, [])

  const toggle = useCallback(() => {
    setPreference(mode === 'dark' ? 'light' : 'dark')
  }, [mode, setPreference])

  const value = useMemo(
    () => ({ theme, mode, preference, setPreference, toggle }),
    [theme, mode, preference, setPreference, toggle],
  )

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
}

function useAppearance(): Appearance {
  const value = useContext(AppearanceContext)
  if (!value) throw new Error('useTheme must be used inside ThemeProvider')
  return value
}

/** The palette, gradients and elevation for the mode currently on screen. */
export function useTheme(): Theme {
  return useAppearance().theme
}

/** The controls — for the appearance switch in About and the header button. */
export function useAppearanceControls(): Omit<Appearance, 'theme'> {
  const { theme: _theme, ...rest } = useAppearance()
  return rest
}

/**
 * A themed stylesheet.
 *
 * `StyleSheet.create` runs once at module scope, so a sheet that closes over
 * colours can never repaint. This calls the factory per theme and caches the
 * result, which means switching mode is a normal re-render rather than a
 * restart, and a screen still pays the cost of building its sheet only twice
 * in a session.
 */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme()
  return useMemo(() => cached(factory, theme), [factory, theme])
}

const sheets = new WeakMap<object, Partial<Record<Mode, unknown>>>()

function cached<T>(factory: (theme: Theme) => T, theme: Theme): T {
  let byMode = sheets.get(factory)
  if (!byMode) {
    byMode = {}
    sheets.set(factory, byMode)
  }
  if (byMode[theme.mode] === undefined) {
    byMode[theme.mode] = factory(theme)
  }
  return byMode[theme.mode] as T
}
