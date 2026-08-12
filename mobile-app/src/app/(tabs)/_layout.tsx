import { Tabs } from 'expo-router'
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
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.line,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.bodyMedium,
          fontSize: 11,
        },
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
