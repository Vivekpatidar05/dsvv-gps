import { Tabs } from 'expo-router'
import { TabBar } from '@/components/ui/TabBar'

/**
 * The five places a visitor can be.
 *
 * Home opens first because the map alone answers "where is everything?" but
 * not "what can this app do?" — and someone standing at the main gate needs
 * the second question answered before the first.
 *
 * Buildings sits beside Map rather than inside it: someone who knows the name
 * of where they are going should not have to find it on a map first, and
 * someone who does not know the name needs the map. They are different tasks,
 * not two views of one.
 */
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'Discover' }} />
      <Tabs.Screen name="buildings" options={{ title: 'Places' }} />
      <Tabs.Screen name="map" options={{ title: 'Map' }} />
      <Tabs.Screen name="saved" options={{ title: 'Saved' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
      <Tabs.Screen name="tourist" options={{ title: 'Heritage', href: null }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan QR', href: null }} />
    </Tabs>
  )
}
