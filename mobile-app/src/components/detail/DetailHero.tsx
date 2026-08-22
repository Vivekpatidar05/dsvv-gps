import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowLeft } from 'lucide-react-native'
import { fonts, glyphFor, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { IconButton } from '@/components/ui/Button'
import { GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'

/**
 * The header at the top of a detail screen.
 *
 * A cover photo when there is one, otherwise the category's gradient with its
 * glyph — so a building nobody has photographed still gets a header that looks
 * intended rather than an empty grey box.
 *
 * When there is a photo, a gradient scrim is laid over its lower half. Without
 * it the white card below floats against whatever the photo happens to be, and
 * a bright sky makes the join look like a rendering fault.
 */
export function DetailHero({
  name,
  category,
  categoryLabel,
  tone,
  coverPhoto,
  meta,
}: {
  name: string
  category: string | null
  categoryLabel: string
  tone: string
  coverPhoto: string | null
  meta?: string | null
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const gradient = t.categoryGradient(category)

  return (
    <View>
      <GradientView colors={gradient} style={styles.banner}>
        {coverPhoto ? (
          <>
            <CoverImage uri={coverPhoto} />
            <GradientView
              colors={['rgba(23,20,50,0)', 'rgba(23,20,50,0.55)']}
              direction="vertical"
              style={styles.scrim}
            />
          </>
        ) : (
          <View style={styles.glyphWrap}>
            <Text style={styles.glyph}>{glyphFor(category)}</Text>
          </View>
        )}

        <SafeAreaView style={styles.backWrap} edges={['top']}>
          <IconButton onPress={() => router.back()} tone="blur" label="Go back">
            <ArrowLeft size={20} color={t.colors.text} />
          </IconButton>
        </SafeAreaView>
      </GradientView>

      <View style={styles.card}>
        <View style={[styles.categoryChip, { backgroundColor: `${tone}1F` }]}>
          <View style={[styles.dot, { backgroundColor: tone }]} />
          <Text style={[styles.categoryText, { color: tone }]}>{categoryLabel}</Text>
        </View>

        <Text style={styles.name}>{name}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  banner: { height: 250, overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  glyphWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 84 },
  backWrap: { position: 'absolute', top: 0, left: spacing.lg },
  card: {
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -26,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    height: 26,
    ...t.shadow.soft,
    shadowOpacity: 0,
    elevation: 0,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  categoryText: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  name: {
    fontFamily: fonts.heading,
    fontSize: 28,
    lineHeight: 34,
    color: t.colors.text,
    marginTop: spacing.sm,
  },
  meta: { fontFamily: fonts.body, fontSize: 14, color: t.colors.textMuted, marginTop: 4 },
})
