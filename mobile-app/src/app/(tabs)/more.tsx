import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import {
  ChevronRight,
  CloudDownload,
  Compass,
  Info,
  Landmark,
  Moon,
  ScanLine,
  Volume2,
} from 'lucide-react-native'
import { CampusHeader } from '@/components/ui/CampusHeader'
import { AppearanceToggle } from '@/components/ui/AppearanceToggle'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'
import { fonts, type Theme } from '@/lib/theme'

export default function MoreScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr, lang } = useI18n()
  const router = useRouter()
  const [expanded, setExpanded] = useState<'appearance' | 'language' | null>(null)
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <CampusHeader />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>{tr('moreEyebrow')}</Text>
        <Text style={styles.title}>{tr('moreTitle')}</Text>
        <View style={styles.welcome}>
          <View style={styles.mark}>
            <Compass size={27} color={t.colors.accent} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.welcomeTitle}>{tr('moreWelcome')}</Text>
            <Text style={styles.subtitle}>{tr('moreWelcomeBody')}</Text>
          </View>
        </View>
        <Text style={styles.eyebrow}>{tr('yourExperience')}</Text>
        <View style={styles.group}>
          <Setting
            icon={Moon}
            title={tr('appearance')}
            body={tr(t.mode === 'dark' ? 'obsidianAppearance' : 'pearlAppearance')}
            expanded={expanded === 'appearance'}
            onPress={() => setExpanded(expanded === 'appearance' ? null : 'appearance')}
          />
          {expanded === 'appearance' && (
            <View style={styles.control}>
              <AppearanceToggle />
            </View>
          )}
          <Setting
            icon={Volume2}
            title={tr('language')}
            body={lang === 'hi' ? 'हिंदी' : 'English'}
            expanded={expanded === 'language'}
            onPress={() => setExpanded(expanded === 'language' ? null : 'language')}
          />
          {expanded === 'language' && (
            <View style={styles.control}>
              <LanguageToggle />
            </View>
          )}
        </View>
        <Text style={styles.eyebrow}>{tr('readyForVisit')}</Text>
        <View style={styles.group}>
          <Setting
            icon={CloudDownload}
            title={tr('campusOfflineTitle')}
            body={tr('campusOfflineBody')}
            onPress={() => router.push('/offline')}
          />
          <Setting
            icon={ScanLine}
            title={tr('scanCampusSign')}
            body={tr('scanCampusSignBody')}
            onPress={() => router.push('/scan')}
          />
          <Setting
            icon={Landmark}
            title={tr('actionTourist')}
            body={tr('campusExploreBody')}
            onPress={() => router.push('/tourist')}
          />
          <Setting
            icon={Info}
            title={tr('aboutApp')}
            body={tr('university')}
            onPress={() => router.push('/about')}
          />
        </View>
        <Text style={styles.footer}>
          {tr('campusUniversity')}
          {'\n'}
          {tr('campusLocation')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}

function Setting({
  icon: Icon,
  title,
  body,
  onPress,
  expanded,
}: {
  icon: typeof Moon
  title: string
  body: string
  onPress: () => void
  expanded?: boolean
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      style={styles.setting}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={expanded === undefined ? undefined : { expanded }}
    >
      <Icon size={20} color={t.colors.accent} strokeWidth={1.7} />
      <View style={styles.copy}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingBody}>{body}</Text>
      </View>
      <ChevronRight
        size={16}
        color={t.colors.textMuted}
        style={expanded ? { transform: [{ rotate: '90deg' }] } : undefined}
      />
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    content: { paddingHorizontal: 22, paddingTop: 13, paddingBottom: 25 },
    eyebrow: {
      fontFamily: fonts.bodySemi,
      fontSize: 9,
      letterSpacing: 1.7,
      color: t.colors.accent,
    },
    title: {
      fontFamily: fonts.display,
      fontSize: 33,
      lineHeight: 40,
      color: t.colors.text,
      marginTop: 12,
      marginBottom: 24,
    },
    welcome: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      padding: 19,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 18,
      marginBottom: 24,
    },
    mark: {
      width: 49,
      height: 49,
      borderRadius: 25,
      borderWidth: 1,
      borderColor: t.colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1 },
    welcomeTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: t.colors.text },
    subtitle: {
      fontFamily: fonts.body,
      fontSize: 10,
      lineHeight: 16,
      color: t.colors.textMuted,
      marginTop: 6,
    },
    group: {
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 17,
      overflow: 'hidden',
      marginTop: 14,
      marginBottom: 24,
    },
    setting: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 15,
      minHeight: 67,
      backgroundColor: t.colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: t.colors.border,
    },
    settingTitle: { fontFamily: fonts.bodyMedium, fontSize: 12, color: t.colors.text },
    settingBody: {
      fontFamily: fonts.body,
      fontSize: 10,
      lineHeight: 16,
      color: t.colors.textMuted,
      marginTop: 5,
    },
    control: { padding: 14, backgroundColor: t.colors.surface },
    footer: {
      fontFamily: fonts.body,
      fontSize: 9,
      letterSpacing: 1,
      lineHeight: 21,
      color: t.colors.textMuted,
      textAlign: 'center',
    },
  })
