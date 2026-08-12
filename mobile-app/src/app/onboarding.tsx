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
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

export const ONBOARDING_KEY = 'dsvv-gps.onboarding-seen'

const { width } = Dimensions.get('window')

const CARDS = [
  {
    glyph: '🗺️',
    tint: '#E2E7FA',
    title: 'Navigate with ease',
    body: 'Find any building on DSVV’s 93-acre campus in seconds, and get walked there step by step.',
  },
  {
    glyph: '🔊',
    tint: '#FFF2E4',
    title: 'Listen as you walk',
    body: 'Every place has an audio guide in English, Hindi and Sanskrit — it starts by itself when you arrive.',
  },
  {
    glyph: '📷',
    tint: '#DDF0E8',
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
            <View style={[styles.art, { backgroundColor: card.tint }]}>
              <Text style={styles.glyph}>{card.glyph}</Text>
            </View>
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

      <Pressable style={styles.button} onPress={next}>
        <Text style={styles.buttonText}>{last ? 'Get started' : 'Next →'}</Text>
      </Pressable>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  skip: { alignSelf: 'flex-end', padding: spacing.lg },
  skipText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted },
  page: {
    width,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  art: {
    width: width - spacing.xxl * 2,
    height: 210,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { fontSize: 72 },
  title: {
    fontFamily: fonts.heading,
    fontSize: 27,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.xxl,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 23,
    color: colors.muted,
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
    backgroundColor: colors.line,
  },
  dotActive: { width: 22, backgroundColor: colors.indigo },
  button: {
    height: 54,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: spacing.xl,
    marginBottom: spacing.xl,
    ...shadow.soft,
  },
  buttonText: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.white },
})
