import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Compass, ScanLine } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { fonts, type Theme } from '@/lib/theme'
import { useI18n } from '@/lib/i18n'
import { LanguageButton } from './LanguageToggle'

/** Shared identity and settings for the campus browsing screens. */
export function CampusHeader() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  return (
    <View style={styles.header}>
      <View style={styles.identity}>
        <View style={styles.mark}>
          <Compass size={23} color={t.colors.accent} />
        </View>
        <View style={styles.brand}>
          <Text style={styles.title}>{tr('campusBrand')}</Text>
          <Text style={styles.location}>{tr('campusCompanion')}</Text>
        </View>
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
      paddingHorizontal: 22,
      paddingTop: 12,
      paddingBottom: 20,
      gap: 8,
    },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    mark: {
      width: 33,
      height: 33,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: t.colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    brand: { flex: 1 },
    title: { fontFamily: fonts.heading, fontSize: 16, letterSpacing: -0.4, color: t.colors.text },
    location: {
      fontFamily: fonts.body,
      fontSize: 7,
      letterSpacing: 1.3,
      color: t.colors.textMuted,
      marginTop: 4,
    },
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
