import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BlurView } from 'expo-blur'
import { Compass, Route, Volume2 } from 'lucide-react-native'
import type { AudioGuide } from '@/hooks/useAudioGuide'
import { spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'
import { Button, IconButton } from '@/components/ui/Button'
import { SpeakingWave } from '@/components/ui/SpeakingWave'

/**
 * The actions pinned to the bottom of a detail screen.
 *
 * Pinned rather than inline because the decision they serve — "take me there"
 * — can arrive at any point in the reading, and premium apps do not make the
 * reader scroll back up to act on it. Frosted glass rather than a solid bar so
 * the content is seen to continue underneath instead of stopping dead.
 */
export function DetailActionBar({
  onNavigate,
  onPointMe,
  audio,
}: {
  onNavigate: () => void
  onPointMe: () => void
  /** Omitted when the place has no narration. */
  audio?: AudioGuide
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const insets = useSafeAreaInsets()

  return (
    <View style={[styles.host, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <BlurView
        intensity={36}
        tint={t.mode === 'dark' ? 'dark' : 'light'}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      {/* The blur alone is too transparent for text under it; this wash keeps
          the bar readable while still showing content moving beneath. */}
      <View style={[StyleSheet.absoluteFill, styles.wash]} />

      <View style={styles.row}>
        {audio && audio.tracks.length > 0 && (
          <IconButton
            onPress={audio.toggle}
            label={audio.speaking ? 'Stop the audio guide' : 'Play the audio guide'}
            size={48}
          >
            {audio.speaking ? (
              <SpeakingWave playing color={t.colors.brand} height={16} />
            ) : (
              <Volume2 size={20} color={t.colors.brand} />
            )}
          </IconButton>
        )}

        <Button
          label={tr('navigate')}
          size="lg"
          icon={<Route size={17} color={t.colors.onBrand} />}
          onPress={onNavigate}
          style={styles.navigate}
        />

        <IconButton onPress={onPointMe} label="Point me there with the camera" size={48}>
          <Compass size={20} color={t.colors.brand} />
        </IconButton>
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.colors.border,
  },
  wash: {
    backgroundColor:
      t.mode === 'light' ? 'rgba(248,245,238,0.94)' : 'rgba(21,22,20,0.94)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  navigate: { flex: 1 },
})
