import { useEffect } from 'react'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { Outfit_500Medium, Outfit_600SemiBold } from '@expo-google-fonts/outfit'
import { Inter_400Regular, Inter_500Medium } from '@expo-google-fonts/inter'
import { colors } from '@/lib/theme'
import { isConfigured, missingEnv } from '@/lib/env'
import { SetupNeeded } from '@/components/SetupNeeded'

// Hold the splash until the fonts are ready, so the first frame is not drawn in
// the system font and then reflowed.
SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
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
        {/* The map is full-bleed — its own search bar sits where a header
            would, so a native header would only steal vertical space. */}
        <Stack.Screen name="index" options={{ headerShown: false }} />
      </Stack>
    </>
  )
}
