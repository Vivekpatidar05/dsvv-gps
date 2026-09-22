import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { ScanLine } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { fonts, text, type Theme } from '@/lib/theme'
import { useI18n } from '@/lib/i18n'
import { LanguageButton } from './LanguageToggle'
import emblem from '../../../assets/images/dsvv-emblem.png'

/** The emblem's own proportions, from the generated asset (168 × 126). */
const EMBLEM_RATIO = 168 / 126
const EMBLEM_HEIGHT = 40

/**
 * Shared identity and settings for the campus browsing screens.
 *
 * The university's emblem and its name, set the way its own lockup sets them:
 * the name on two lines beside the mark. The emblem is the same crop the
 * launcher icon is made from (scripts/make-logo-icons.mjs), so the icon a
 * visitor taps and the mark they land on are one mark.
 *
 * The name is live text rather than the lockup's image. The official wordmark
 * is white on a transparent canvas, so it vanishes on the pearl ground, and an
 * image of words cannot switch to Hindi or grow with the phone's font size.
 */
export function CampusHeader() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr, lang } = useI18n()
  const name = tr('universityName')
  return (
    <View style={styles.header}>
      <View
        style={styles.identity}
        accessible
        accessibilityRole="header"
        accessibilityLabel={name.replace('\n', ' ')}
      >
        <Image source={emblem} style={styles.emblem} contentFit="contain" accessible={false} />
        {/* "VISHWAVIDYALAYA" measures 137pt, against 155pt free on a 360pt
            phone. A large system font size would break the word in half;
            shrinking a little is the better failure. */}
        <Text
          style={[styles.name, lang === 'hi' ? styles.nameHi : styles.nameEn]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {name}
        </Text>
      </View>
      <View style={styles.actions}>
        <LanguageButton />
        <Pressable
          onPress={() => router.push('/scan')}
          style={styles.settings}
          accessibilityRole="button"
          accessibilityLabel={tr('scanCampusSign')}
        >
          <ScanLine size={19} color={t.colors.text} />
        </Pressable>
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 14,
      gap: 8,
    },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    emblem: { height: EMBLEM_HEIGHT, width: Math.round(EMBLEM_HEIGHT * EMBLEM_RATIO) },
    name: { flex: 1, color: t.colors.text },
    // Capitals with open tracking, as the university sets its own name. Kept
    // off the Hindi: letter-spacing splits Devanagari's headline bar into
    // separate pieces, one per letter.
    nameEn: {
      fontFamily: fonts.heading,
      fontSize: 13,
      lineHeight: 17,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    nameHi: { ...text.h3, lineHeight: 22 },
    actions: { flexDirection: 'row', gap: 6 },
    settings: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
  })
