import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { Info, Pause, Play, Volume2 } from 'lucide-react-native'
import type { AudioGuide as AudioGuideState } from '@/hooks/useAudioGuide'
import { colors, fonts, gradients, radius, shadow, spacing } from '@/lib/theme'
import { GradientView } from '@/components/ui/Gradient'

/** Compact codes for the language chips, as in the design. */
const SHORT: Record<string, string> = { en: 'EN', hi: 'हिं', sa: 'सं' }

/**
 * The audio guide card.
 *
 * Stop rather than pause: expo-speech's pause is iOS-only and this app targets
 * Android, so a pause control would silently do nothing on the one platform
 * being tested.
 */
export function AudioGuide({ guide }: { guide: AudioGuideState }) {
  if (!guide.active) return null

  return (
    <View style={styles.card}>
      <View style={styles.main}>
        <Pressable
          onPress={guide.toggle}
          accessibilityRole="button"
          accessibilityLabel={guide.speaking ? 'Stop the audio guide' : 'Play the audio guide'}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <GradientView
            colors={guide.speaking ? gradients.clay : gradients.brand}
            style={styles.play}
          >
            {guide.speaking ? (
              <Pause size={22} color={colors.white} fill={colors.white} />
            ) : (
              <Play size={22} color={colors.white} fill={colors.white} />
            )}
          </GradientView>
        </Pressable>

        <View style={styles.text}>
          <Text style={styles.title}>
            {guide.speaking ? 'Playing audio guide' : 'Play Audio Guide'}
          </Text>
          <View style={styles.sub}>
            <Volume2 size={12} color={colors.muted} />
            <Text style={styles.subText}>
              {guide.speaking ? `In ${guide.active.label}` : 'Listen while you walk'}
            </Text>
          </View>
        </View>

        {guide.tracks.length > 1 && (
          <View style={styles.langs}>
            {guide.tracks.map((track) => {
              const active = track.lang === guide.active?.lang
              return (
                <Pressable
                  key={track.lang}
                  onPress={() => guide.selectLanguage(track.lang)}
                  accessibilityRole="button"
                  accessibilityLabel={`Listen in ${track.label}`}
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.lang,
                    active && styles.langActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.langText, active && styles.langTextActive]}>
                    {SHORT[track.lang] ?? track.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        )}
      </View>

      {!guide.voiceAvailable && (
        <View style={styles.notice}>
          <Info size={13} color={colors.saffron} />
          <Text style={styles.noticeText}>
            No {guide.active.label} voice on this phone, so it will read in another accent.
            Add one under Settings → Languages → Text-to-speech.
          </Text>
        </View>
      )}

      <View style={styles.autoRow}>
        <Text style={styles.autoLabel}>Play automatically on arrival</Text>
        <Switch
          value={guide.autoPlay}
          onValueChange={guide.setAutoPlay}
          trackColor={{ true: colors.indigo, false: colors.line }}
          thumbColor={colors.white}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.lg,
    ...shadow.soft,
  },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  play: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...shadow.soft,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  text: { flex: 1 },
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.ink },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  subText: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  langs: { flexDirection: 'row', gap: 4 },
  lang: {
    minWidth: 36,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langActive: { backgroundColor: colors.saffron, ...shadow.soft },
  langText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  langTextActive: { color: colors.white },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.saffronLight,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  noticeText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 16,
    color: colors.ink,
  },
  autoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  autoLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
})
