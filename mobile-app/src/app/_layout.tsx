import { useEffect, useRef, type ReactNode } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { Stack, useRouter } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
// Imported from the per-weight subpaths, not the package root. The root
// re-exports every weight, and Metro bundles whatever is reachable — the
// previous build shipped eighteen weights of Inter, about six megabytes of
// font nobody could see. These six are the six the app actually uses.
import { Sora_600SemiBold } from '@expo-google-fonts/sora/600SemiBold'
import { Sora_700Bold } from '@expo-google-fonts/sora/700Bold'
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular'
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium'
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold'
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { ThemeProvider, useTheme } from '@/lib/ThemeContext'
import { LanguageProvider } from '@/lib/i18n'
import { fonts } from '@/lib/theme'
import { isConfigured, missingEnv } from '@/lib/env'
import { SetupNeeded } from '@/components/SetupNeeded'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { OfflineToast } from '@/components/ui/OfflineToast'
import { ONBOARDING_KEY } from './onboarding'

// Hold the splash until the fonts are ready, so the first frame is not drawn in
// the system font and then reflowed.
SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Sora_600SemiBold,
    Sora_700Bold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  })

  useEffect(() => {
    // Hide on error too — a missing font should degrade to the system face,
    // not leave a visitor staring at a splash screen forever.
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync()
    }
  }, [fontsLoaded, fontError])

  if (!fontsLoaded && !fontError) return null

  return (
    // The gesture root must sit above every screen for the draggable place
    // sheet and the pinch-to-zoom viewer to receive touches at all.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <LanguageProvider>
          <ErrorBoundary>
            <Chrome />
          </ErrorBoundary>
        </LanguageProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}

/**
 * Everything that needs the theme, which is why it sits below the provider
 * rather than in RootLayout: navigation chrome and the status bar have to
 * repaint when the mode changes, and a hook cannot read a context supplied by
 * its own component.
 */
function Chrome(): ReactNode {
  const t = useTheme()
  const router = useRouter()
  // Guards against a second redirect if fonts resolve in two passes.
  const redirected = useRef(false)

  // Send first-time visitors through the intro once.
  useEffect(() => {
    let cancelled = false

    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((seen) => {
        if (cancelled || redirected.current || seen === 'true') return
        redirected.current = true
        router.replace('/onboarding')
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [router])

  // Before any screen mounts: a build without keys explains itself rather than
  // failing somewhere deeper with a network error.
  if (!isConfigured) {
    return (
      <>
        <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
        <SetupNeeded missing={missingEnv} />
      </>
    )
  }

  return (
    <>
      {/* Light glyphs in dark mode, dark in light — the status bar sits on the
          page ground, not on the old indigo header. */}
      <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.colors.bg },
          headerTintColor: t.colors.text,
          headerTitleStyle: { fontFamily: fonts.heading, fontSize: 17 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.colors.bg },
          animation: 'slide_from_right',
        }}
      >
        {/* The tab group draws its own chrome. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack>

      {/* Above every screen: connectivity changes are app-wide news. */}
      <OfflineToast />
    </>
  )
}
