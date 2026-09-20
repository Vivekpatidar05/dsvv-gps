import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
// From expo-router's own re-export, not @react-navigation/bottom-tabs: expo-router
// vendors its own copy of the tab navigator, and the two props types are
// structurally different enough that TypeScript rejects the swap.
import type { BottomTabBarProps } from 'expo-router/tabs'
import { Bookmark, Building2, Compass, Ellipsis, Map } from 'lucide-react-native'
import { text } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n, type StrKey } from '@/lib/i18n'

const ICONS: Record<string, typeof Map> = {
  index: Compass,
  map: Map,
  buildings: Building2,
  saved: Bookmark,
  more: Ellipsis,
}

const LABEL_KEYS: Record<string, StrKey> = {
  index: 'tabHome',
  map: 'tabMap',
  buildings: 'tabBuildings',
  saved: 'tabSaved',
  more: 'tabMore',
}

/**
 * The bottom navigation.
 *
 * A champagne map action anchors the centre. Active destinations use a quiet
 * underline, with a dividing line above the navigation.
 *
 * The bottom inset is applied by the native SafeAreaView component rather
 * than the `useSafeAreaInsets` hook. Android draws its own navigation bar
 * over the app in edge-to-edge mode, and on some handsets the JS-side inset
 * value arrives as zero on the first layout and never updates — which put
 * this whole bar underneath the system buttons on exactly those phones. The
 * native component measures the inset in the view itself, so it is correct on
 * the first frame on every device.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const styles = useThemedStyles(makeStyles)

  return (
    <SafeAreaView edges={['bottom']} style={styles.bar}>
      <View style={styles.row}>
        {state.routes
          .filter((route) => route.name in LABEL_KEYS)
          .map((route) => (
            <TabButton
              key={route.key}
              name={route.name}
              focused={state.routes[state.index].key === route.key}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                })
                if (!event.defaultPrevented) {
                  navigation.navigate(route.name)
                }
              }}
            />
          ))}
      </View>
    </SafeAreaView>
  )
}

function TabButton({
  name,
  focused,
  onPress,
}: {
  name: string
  focused: boolean
  onPress: () => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const Icon = ICONS[name] ?? Map
  const label = LABEL_KEYS[name] ? tr(LABEL_KEYS[name]) : name

  return (
    <Pressable
      onPress={onPress}
      style={[styles.tab, focused && styles.tabActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
    >
      <View style={name === 'map' ? styles.mapCircle : styles.pillWrap}>
        <Icon
          size={name === 'map' ? 23 : 20}
          color={name === 'map' ? t.colors.onBrand : focused ? t.colors.accent : t.colors.textMuted}
          strokeWidth={1.7}
        />
      </View>

      {name !== 'map' && (
        <Text style={[styles.label, focused && styles.labelActive]} numberOfLines={1}>
          {label}
        </Text>
      )}
      {focused && name !== 'map' && <View style={styles.indicator} />}
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      backgroundColor: t.colors.bg,
      // A hairline along the top edge. In dark mode the bar and the page ground
      // are both dark and the shadow does nothing, so this line is the only
      // thing separating them.
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: t.colors.border,
    },
    row: {
      flexDirection: 'row',
      minHeight: 76,
      paddingTop: 7,
      paddingBottom: 9,
      paddingHorizontal: 12,
      gap: 3,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 6,
      borderRadius: 13,
    },
    tabActive: {},
    mapCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: t.colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    indicator: {
      width: 12,
      height: 2,
      borderRadius: 2,
      backgroundColor: t.colors.accent,
      position: 'absolute',
      bottom: 0,
    },
    pillWrap: {
      width: 40,
      height: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // The tab bar sits at the floor of the scale: five labels have to fit
    // across the narrowest phone, and Hindi sets wider than English.
    label: { ...text.overline, letterSpacing: 0.2, textTransform: 'none', color: t.colors.textMuted },
    labelActive: { color: t.colors.accent },
  })
