import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CloudOff, Wifi } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'
import { useOffline } from '@/lib/net-status'

/**
 * A small pill that drops in below the status bar when the network goes, and
 * says "back online" for a moment when it returns.
 *
 * A toast rather than a dialog on purpose: losing signal mid-campus changes
 * nothing about what the visitor can do — every screen keeps working from its
 * cache — so the right register is a passing remark, not an interruption. It
 * accepts no touches at all, so it can never block the map underneath it.
 */
export function OfflineToast() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const insets = useSafeAreaInsets()
  const offline = useOffline()

  const [shown, setShown] = useState<'offline' | 'online' | null>(null)
  const slide = useRef(new Animated.Value(0)).current
  // Tracks whether the app was ever offline, so launch does not open with a
  // spurious "back online".
  const wasOffline = useRef(false)

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | null = null

    const show = () =>
      Animated.spring(slide, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 6 })
    const hide = () =>
      Animated.timing(slide, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      })

    if (offline) {
      wasOffline.current = true
      setShown('offline')
      show().start()
    } else if (wasOffline.current) {
      wasOffline.current = false
      setShown('online')
      show().start()
      hideTimer = setTimeout(() => {
        hide().start(({ finished }) => finished && setShown(null))
      }, 2200)
    } else {
      hide().start(({ finished }) => finished && setShown(null))
    }

    return () => {
      if (hideTimer) clearTimeout(hideTimer)
    }
  }, [offline, slide])

  if (!shown) return null
  const online = shown === 'online'

  return (
    <View
      style={[styles.host, { top: insets.top + spacing.sm }]}
      pointerEvents="none"
    >
      <Animated.View
        style={[
          styles.pill,
          online && styles.pillOnline,
          {
            opacity: slide,
            transform: [
              { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-56, 0] }) },
            ],
          },
        ]}
      >
        {online ? (
          <Wifi size={14} color={t.colors.success} />
        ) : (
          <CloudOff size={14} color={t.colors.accent} />
        )}
        <Text style={[styles.text, online && styles.textOnline]}>
          {online ? tr('backOnline') : tr('offlineToast')}
        </Text>
      </Animated.View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 40,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.raised,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    ...t.shadow.lift,
  },
  pillOnline: { borderColor: t.colors.successSoft },
  text: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: t.colors.text },
  textOnline: { color: t.colors.success },
})
