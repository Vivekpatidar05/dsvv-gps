import { useRef, useState } from 'react'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { QrCode, Route, Volume2, type LucideIcon } from 'lucide-react-native'
import { fonts, spacing, type GradientName } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n, type StrKey } from '@/lib/i18n'
import { GradientView } from '@/components/ui/Gradient'
import { Button } from '@/components/ui/Button'

export const ONBOARDING_KEY = 'dsvv-gps.onboarding-seen'

const CARDS: { icon: LucideIcon; tint: GradientName; titleKey: StrKey; bodyKey: StrKey }[] = [
  { icon: Route, tint: 'brand', titleKey: 'obNavigateTitle', bodyKey: 'obNavigateBody' },
  { icon: Volume2, tint: 'saffron', titleKey: 'obListenTitle', bodyKey: 'obListenBody' },
  { icon: QrCode, tint: 'teal', titleKey: 'obScanTitle', bodyKey: 'obScanBody' },
]

/**
 * Shown once, on first launch.
 *
 * Skippable from the first card: a visitor already standing at the gate wants
 * the map, not a tour of the app.
 */
export default function OnboardingScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const { width } = useWindowDimensions()
  const scrollRef = useRef<ScrollView>(null)
  const [index, setIndex] = useState(0)

  async function finish() {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch(() => undefined)
    router.replace('/')
  }

  function next() {
    if (index >= CARDS.length - 1) {
      void finish()
      return
    }
    scrollRef.current?.scrollTo({ x: width * (index + 1), animated: true })
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
  }

  const last = index === CARDS.length - 1

  return (
    <SafeAreaView style={styles.screen}>
      <Pressable style={styles.skip} onPress={finish} hitSlop={12}>
        <Text style={styles.skipText}>{tr('skip')}</Text>
      </Pressable>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
      >
        {CARDS.map((card) => {
          const Icon = card.icon
          return (
            <View key={card.titleKey} style={[styles.page, { width }]}>
              <GradientView
                colors={t.gradients[card.tint]}
                style={[styles.art, { width: width - spacing.xxl * 2 }]}
              >
                {/* A large stroked icon in the design's own line weight — the
                    same mark on every phone, unlike an emoji. */}
                <View style={styles.iconRing}>
                  <Icon size={64} color="rgba(255,255,255,0.95)" strokeWidth={1.5} />
                </View>
              </GradientView>
              <Text style={styles.title}>{tr(card.titleKey)}</Text>
              <Text style={styles.body}>{tr(card.bodyKey)}</Text>
            </View>
          )
        })}
      </ScrollView>

      <View style={styles.dots}>
        {CARDS.map((card, dotIndex) => (
          <View
            key={card.titleKey}
            style={[styles.dot, dotIndex === index && styles.dotActive]}
          />
        ))}
      </View>

      <View style={styles.buttonWrap}>
        <Button
          label={last ? tr('getStarted') : tr('next')}
          variant="primary"
          size="lg"
          fullWidth
          onPress={next}
        />
      </View>
    </SafeAreaView>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.surface },
  skip: { alignSelf: 'flex-end', padding: spacing.lg },
  skipText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: t.colors.textMuted },
  page: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  art: {
    height: 230,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...t.shadow.lift,
  },
  iconRing: {
    width: 128,
    height: 128,
    borderRadius: 42,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 27,
    color: t.colors.text,
    textAlign: 'center',
    marginTop: spacing.xxl,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 23,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: t.colors.border,
  },
  dotActive: { width: 22, backgroundColor: t.colors.brandDeep },
  buttonWrap: { marginHorizontal: spacing.xl, marginBottom: spacing.xl },
})
