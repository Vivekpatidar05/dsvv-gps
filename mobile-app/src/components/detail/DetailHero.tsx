import { StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowLeft } from 'lucide-react-native'
import { colors, fonts, glyphFor, radius, spacing, tintFor } from '@/lib/theme'
import { IconButton } from '@/components/ui/Button'
import { Pill } from '@/components/ui/Chips'

/**
 * The coloured header at the top of a detail screen.
 *
 * A cover photo when there is one, otherwise the category's tint with its
 * glyph — so a building with no photography still gets a header that looks
 * deliberate rather than an empty grey box. The title sits on the white card
 * below rather than over the image, which keeps it readable whatever the photo
 * happens to be.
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
  const router = useRouter()

  return (
    <View>
      <View style={[styles.banner, { backgroundColor: tintFor(category) }]}>
        {coverPhoto ? (
          <Image source={{ uri: coverPhoto }} style={styles.cover} contentFit="cover" />
        ) : (
          <Text style={styles.glyph}>{glyphFor(category)}</Text>
        )}

        <SafeAreaView style={styles.backWrap} edges={['top']}>
          <IconButton onPress={() => router.back()} tone="blur" label="Go back">
            <ArrowLeft size={20} color={colors.ink} />
          </IconButton>
        </SafeAreaView>
      </View>

      <View style={styles.card}>
        <Text style={styles.name}>{name}</Text>
        <View style={styles.metaRow}>
          <Pill label={categoryLabel} tone={tone} />
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    height: 230,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: { width: '100%', height: '100%' },
  glyph: { fontSize: 76 },
  backWrap: { position: 'absolute', top: 0, left: spacing.lg },
  card: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    marginTop: -22,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  name: {
    fontFamily: fonts.heading,
    fontSize: 26,
    lineHeight: 32,
    color: colors.ink,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
})
