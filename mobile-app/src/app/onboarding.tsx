import { useRef, useState } from 'react'
import {
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fonts, spacing, type GradientName } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { GradientView } from '@/components/ui/Gradient'
import { Button } from '@/components/ui/Button'

export const ONBOARDING_KEY = 'dsvv-gps.onboarding-seen'

const { width } = Dimensions.get('window')

const CARDS: { glyph: string; tint: GradientName; title: string; body: string }[] = [
  {
    glyph: '🗺️',
    tint: 'brand',
    title: 'Navigate with ease',
    body: 'Find any building on DSVV’s 93-acre campus in seconds, and get walked there step by step.',
  },
  {
    glyph: '🔊',
    tint: 'saffron',
    title: 'Listen as you walk',
    body: 'Every place has an audio guide in English, Hindi and Sanskrit — it starts by itself when you arrive.',
  },
  {
    glyph: '📷',
    tint: 'teal',
    title: 'Scan any signboard',
    body: 'Point your camera at the QR code on a campus sign to open that place instantly.',
  },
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
        <Text style={styles.skipText}>Skip</Text>
      </Pressable>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
      >
        {CARDS.map((card) => (
          <View key={card.title} style={styles.page}>
            <GradientView colors={t.gradients[card.tint]} style={styles.art}>
              <Text style={styles.glyph}>{card.glyph}</Text>
            </GradientView>
            <Text style={styles.title}>{card.title}</Text>
            <Text style={styles.body}>{card.body}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {CARDS.map((card, dotIndex) => (
          <View
            key={card.title}
            style={[styles.dot, dotIndex === index && styles.dotActive]}
          />
        ))}
      </View>

      <View style={styles.buttonWrap}>
        <Button
          label={last ? 'Get started' : 'Next'}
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
    width,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  art: {
    width: width - spacing.xxl * 2,
    height: 230,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...t.shadow.lift,
  },
  glyph: { fontSize: 72 },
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
