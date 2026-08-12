import { useEffect, useRef } from 'react'
import { Stack, useRouter } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { Outfit_500Medium, Outfit_600SemiBold } from '@expo-google-fonts/outfit'
import { Inter_400Regular, Inter_500Medium } from '@expo-google-fonts/inter'
import { colors } from '@/lib/theme'
import { isConfigured, missingEnv } from '@/lib/env'
import { SetupNeeded } from '@/components/SetupNeeded'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { ONBOARDING_KEY } from './onboarding'

// Hold the splash until the fonts are ready, so the first frame is not drawn in
// the system font and then reflowed.
SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const router = useRouter()
  // Guards against a second redirect if fonts resolve in two passes.
  const redirected = useRef(false)

  const [fontsLoaded, fontError] = useFonts({
    Outfit_500Medium,
    Outfit_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
  })

  useEffect(() => {
    // Hide on error too — a missing font should degrade to the system face,
    // not leave a visitor staring at a splash screen forever.
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync()
    }
  }, [fontsLoaded, fontError])

  // Send first-time visitors through the intro once. Checked after fonts so
  // the redirect does not race the splash screen.
  useEffect(() => {
    if (!fontsLoaded && !fontError) return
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
  }, [fontsLoaded, fontError, router])

  if (!fontsLoaded && !fontError) return null

  // Before any screen mounts: a build without keys explains itself rather
  // than failing somewhere deeper with a network error.
  if (!isConfigured) {
    return (
      <>
        <StatusBar style="dark" />
        <SetupNeeded missing={missingEnv} />
      </>
    )
  }

  return (
    <>
      {/* Light content over the indigo header bars. */}
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.indigo },
          headerTintColor: colors.white,
          headerTitleStyle: { fontFamily: 'Outfit_600SemiBold', fontSize: 18 },
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        {/* The tab group draws its own chrome. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack>
    </>
  )
}
