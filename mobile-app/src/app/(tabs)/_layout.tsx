import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Building2, Info, Landmark, Map, ScanLine } from 'lucide-react-native'
import { colors, fonts } from '@/lib/theme'

/**
 * The five places a visitor can be.
 *
 * Buildings sits beside Map rather than inside it: someone who knows the name
 * of where they are going should not have to find it on a map first, and
 * someone who does not know the name needs the map. They are different tasks,
 * not two views of one.
 */
export default function TabsLayout() {
  /*
   * Android's three-button navigation bar sits on top of the app, so a fixed
   * tab height puts the tabs underneath it and the buttons become unreachable.
   * Gesture navigation reports a small inset and looks fine, which is why it
   * only showed up in button mode. Adding the inset lifts the bar clear in
   * both.
   */
  const insets = useSafeAreaInsets()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          height: 60 + insets.bottom,
          paddingBottom: 6 + insets.bottom,
          paddingTop: 8,
          elevation: 12,
          shadowColor: colors.ink,
          shadowOpacity: 0.06,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -4 },
        },
        tabBarLabelStyle: {
          fontFamily: fonts.bodyMedium,
          fontSize: 11,
          marginTop: 2,
        },
        tabBarItemStyle: { paddingVertical: 2 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Map',
          tabBarIcon: ({ color, size }) => <Map size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="buildings"
        options={{
          title: 'Buildings',
          tabBarIcon: ({ color, size }) => <Building2 size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="tourist"
        options={{
          title: 'Tourist',
          tabBarIcon: ({ color, size }) => <Landmark size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: 'Scan QR',
          tabBarIcon: ({ color, size }) => <ScanLine size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="about"
        options={{
          title: 'About',
          tabBarIcon: ({ color, size }) => <Info size={size - 2} color={color} />,
        }}
      />
    </Tabs>
  )
}
