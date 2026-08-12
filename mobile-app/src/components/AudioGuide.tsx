import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { Info, Play, Square, Volume2 } from 'lucide-react-native'
import type { AudioGuide as AudioGuideState } from '@/hooks/useAudioGuide'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

/**
 * The audio guide player.
 *
 * Stop rather than pause: expo-speech's pause is iOS-only, and this app is
 * built for Android. A pause button that did nothing on the target platform
 * would be worse than not having one.
 */
export function AudioGuide({ guide }: { guide: AudioGuideState }) {
  if (!guide.active) return null

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Volume2 size={16} color={colors.saffron} />
          <Text style={styles.title}>Audio guide</Text>
        </View>

        {guide.tracks.length > 1 && (
          <View style={styles.tabs}>
            {guide.tracks.map((track) => {
              const isActive = track.lang === guide.active?.lang
              return (
                <Pressable
                  key={track.lang}
                  onPress={() => guide.selectLanguage(track.lang)}
                  style={[styles.tab, isActive && styles.tabActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                >
                  <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                    {track.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        )}
      </View>

      <Pressable
        onPress={guide.toggle}
        style={[styles.button, guide.speaking && styles.buttonStop]}
        accessibilityRole="button"
        accessibilityLabel={guide.speaking ? 'Stop the audio guide' : 'Play the audio guide'}
      >
        {guide.speaking ? (
          <Square size={16} color={colors.white} fill={colors.white} />
        ) : (
          <Play size={16} color={colors.white} fill={colors.white} />
        )}
        <Text style={styles.buttonText}>
          {guide.speaking ? 'Stop' : `Listen in ${guide.active.label}`}
        </Text>
      </Pressable>

      {!guide.voiceAvailable && (
        <View style={styles.notice}>
          <Info size={14} color={colors.saffron} />
          <Text style={styles.noticeText}>
            This phone has no {guide.active.label} voice installed, so it will read in another
            accent. Add one under Settings → Languages → Text-to-speech.
          </Text>
        </View>
      )}

      <View style={styles.autoRow}>
        <Text style={styles.autoLabel}>Play automatically</Text>
        <Switch
          value={guide.autoPlay}
          onValueChange={guide.setAutoPlay}
          trackColor={{ true: colors.indigo, false: colors.line }}
          thumbColor={colors.white}
        />
      </View>
      <Text style={styles.autoHint}>
        Turn this off to keep the app silent until you press play — useful inside temples.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
    ...shadow.soft,
  },
  headerRow: {
    gap: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: colors.ink,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    padding: 3,
    gap: 3,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  tabActive: {
    backgroundColor: colors.white,
    ...shadow.soft,
  },
  tabText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.muted,
  },
  tabTextActive: {
    color: colors.ink,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
    marginTop: spacing.md,
  },
  buttonStop: {
    backgroundColor: colors.clay,
  },
  buttonText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.white,
  },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.saffronLight,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  noticeText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
  autoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  autoLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  autoHint: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
})
