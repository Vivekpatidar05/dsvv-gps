import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { Info, Pause, Play, Volume2 } from 'lucide-react-native'
import type { AudioGuide as AudioGuideState } from '@/hooks/useAudioGuide'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'
import { GradientView } from '@/components/ui/Gradient'
import { SpeakingWave } from '@/components/ui/SpeakingWave'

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
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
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
            colors={guide.speaking ? t.gradients.clay : t.gradients.brand}
            style={styles.play}
          >
            {guide.speaking ? (
              <Pause size={22} color={t.colors.onBrand} fill={t.colors.onBrand} />
            ) : (
              <Play size={22} color={t.colors.onBrand} fill={t.colors.onBrand} />
            )}
          </GradientView>
        </Pressable>

        <View style={styles.text}>
          <Text style={styles.title}>
            {guide.speaking ? tr('playingAudioGuide') : tr('hearStory')}
          </Text>
          <View style={styles.sub}>
            {/* A moving wave while it plays: the card should visibly be
                speaking, not merely claim to be. */}
            {guide.speaking ? (
              <SpeakingWave playing color={t.colors.brand} height={12} />
            ) : (
              <Volume2 size={12} color={t.colors.textMuted} />
            )}
            <Text style={styles.subText}>
              {guide.speaking
                ? tr('inLanguage', { lang: guide.active.label })
                : tr('personalAudio')}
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
          <Info size={13} color={t.colors.accent} />
          <Text style={styles.noticeText}>
            {tr('noVoiceInstalled', { lang: guide.active.label })}
          </Text>
        </View>
      )}

      <View style={styles.autoRow}>
        <Text style={styles.autoLabel}>{tr('autoPlayArrival')}</Text>
        <Switch
          value={guide.autoPlay}
          onValueChange={guide.setAutoPlay}
          trackColor={{ true: t.colors.brandDeep, false: t.colors.border }}
          thumbColor={t.colors.onBrand}
        />
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  card: {
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  play: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...t.shadow.soft,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  text: { flex: 1 },
  title: { fontFamily: fonts.bodyMedium, fontSize: 12, color: t.colors.text },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  subText: { fontFamily: fonts.body, fontSize: 9, lineHeight: 14, color: t.colors.textMuted, flex: 1 },
  langs: { flexDirection: 'row', gap: 4 },
  lang: {
    minWidth: 36,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langActive: { backgroundColor: t.colors.brand },
  langText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: t.colors.textMuted },
  langTextActive: { color: t.colors.onBrand },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: t.colors.accentSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  noticeText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 16,
    color: t.colors.text,
  },
  autoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
  },
  autoLabel: { fontFamily: fonts.body, fontSize: 13, color: t.colors.text },
})
