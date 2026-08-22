import { useEffect, useRef } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
// From expo-router's own re-export, not @react-navigation/bottom-tabs: expo-router
// vendors its own copy of the tab navigator, and the two props types are
// structurally different enough that TypeScript rejects the swap.
import type { BottomTabBarProps } from 'expo-router/tabs'
import { Building2, House, Landmark, Map, ScanLine } from 'lucide-react-native'
import { fonts, glow, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { GradientView } from './Gradient'

const ICONS: Record<string, typeof Map> = {
  index: House,
  map: Map,
  buildings: Building2,
  tourist: Landmark,
  scan: ScanLine,
}

const LABELS: Record<string, string> = {
  index: 'Home',
  map: 'Map',
  buildings: 'Buildings',
  tourist: 'Tourist',
  scan: 'Scan',
}

/**
 * The bottom navigation.
 *
 * Replaces the default bar, which was grey icons on flat white and read as
 * unfinished next to the rest of the app. The active tab now sits on a
 * gradient pill that scales in when selected, so the current section is
 * obvious at a glance rather than being a slight difference in icon tint.
 *
 * The safe-area inset is added to the height because Android's three-button
 * navigation bar draws on top of the app, and a fixed height puts the tabs
 * underneath it.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()

  return (
    <View
      style={[
        styles.bar,
        { height: 62 + insets.bottom, paddingBottom: insets.bottom },
      ]}
    >
      {state.routes.map((route, index) => (
        <TabButton
          key={route.key}
          name={route.name}
          focused={state.index === index}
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
  const Icon = ICONS[name] ?? Map
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current

  useEffect(() => {
    Animated.spring(progress, {
      toValue: focused ? 1 : 0,
      useNativeDriver: true,
      speed: 18,
      bounciness: 8,
    }).start()
  }, [focused, progress])

  return (
    <Pressable
      onPress={onPress}
      style={styles.tab}
      accessibilityRole="button"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={LABELS[name] ?? name}
    >
      <View style={styles.pillWrap}>
        <Animated.View
          style={[
            styles.pill,
            glow(t.gradients.brand[0], t.mode),
            {
              opacity: progress,
              transform: [
                { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
              ],
            },
          ]}
          pointerEvents="none"
        >
          <GradientView colors={t.gradients.brand} style={styles.pillFill} />
        </Animated.View>

        <Icon
          size={21}
          color={focused ? t.colors.onBrand : t.colors.textMuted}
          strokeWidth={focused ? 2.4 : 2}
        />
      </View>

      <Text style={[styles.label, focused && styles.labelActive]} numberOfLines={1}>
        {LABELS[name] ?? name}
      </Text>
    </Pressable>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 10,
    // A hairline along the top edge. In dark mode the bar and the page ground
    // are both dark and the shadow does nothing, so this line is the only
    // thing separating them.
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    ...t.shadow.lift,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pillWrap: {
    width: 56,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  pillFill: { flex: 1 },
  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10.5,
    letterSpacing: 0.1,
    color: t.colors.textSubtle,
  },
  labelActive: { fontFamily: fonts.bodyBold, color: t.colors.brand },
})
