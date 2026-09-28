import { useCallback, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useRouter } from 'expo-router'
import { Image } from 'expo-image'
import {
  ChevronRight,
  CloudDownload,
  Compass,
  Footprints,
  Info,
  Landmark,
  LifeBuoy,
  MapPinned,
  Moon,
  Route,
  ScanLine,
  Users,
  Vibrate,
  Volume2,
} from 'lucide-react-native'
import { CampusHeader } from '@/components/ui/CampusHeader'
import { AppearanceToggle } from '@/components/ui/AppearanceToggle'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'
import { text, type Theme } from '@/lib/theme'
import { setGuidanceMode, useGuidanceMode } from '@/lib/guidance-mode'
import { setWalkSharing, walkSharingChoice } from '@/lib/walk-share'
import { resetPace, usePaceRecord } from '@/lib/pace-store'
import { paceOf } from '@/lib/learning'
import emblem from '../../../assets/images/dsvv-emblem.png'

export default function MoreScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr, lang } = useI18n()
  const router = useRouter()
  const [expanded, setExpanded] = useState<'appearance' | 'language' | null>(null)
  const guidance = useGuidanceMode()
  const [sharing, setSharing] = useState(false)
  const paceRecord = usePaceRecord()

  // Read each time the tab is opened, not once: the tab stays mounted, and
  // the question at the end of a guided walk can change the answer meanwhile.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false
      walkSharingChoice()
        .then((choice) => {
          if (!cancelled) setSharing(choice === 'on')
        })
        .catch(() => undefined)
      return () => {
        cancelled = true
      }
    }, []),
  )

  const paceMinutes = Math.round(paceRecord.seconds / 60)
  const paceKmh = (paceOf(paceRecord) * 3.6).toFixed(1)

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <CampusHeader />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>{tr('moreEyebrow')}</Text>
        <Text style={styles.title}>{tr('moreTitle')}</Text>
        <View style={styles.welcome}>
          <Image source={emblem} style={styles.mark} contentFit="contain" accessible={false} />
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
          <SettingSwitch
            icon={Vibrate}
            title={tr('guidanceTitle')}
            body={tr('guidanceMoreBody')}
            value={guidance}
            onChange={(on) => void setGuidanceMode(on)}
          />
          <SettingSwitch
            icon={MapPinned}
            title={tr('shareWalksTitle')}
            body={tr('shareWalksMoreBody')}
            value={sharing}
            onChange={(on) => {
              setSharing(on)
              void setWalkSharing(on)
            }}
          />
          <View style={styles.setting}>
            <Footprints size={20} color={t.colors.accent} strokeWidth={1.7} />
            <View style={styles.copy}>
              <Text style={styles.settingTitle}>{tr('paceTitle')}</Text>
              <Text style={styles.settingBody}>
                {paceMinutes >= 1
                  ? tr('paceLearned', { speed: paceKmh, minutes: paceMinutes })
                  : tr('paceDefault')}
              </Text>
            </View>
            {paceMinutes >= 1 && (
              <Pressable
                onPress={() => void resetPace()}
                hitSlop={8}
                accessibilityRole="button"
                style={styles.reset}
              >
                <Text style={styles.resetText}>{tr('paceReset')}</Text>
              </Pressable>
            )}
          </View>
        </View>
        <Text style={styles.eyebrow}>{tr('readyForVisit')}</Text>
        <View style={styles.group}>
          <Setting
            icon={Route}
            title={tr('planTitle')}
            body={tr('planMoreBody')}
            onPress={() => router.push('/plan')}
          />
          <Setting
            icon={Users}
            title={tr('groupTitle')}
            body={tr('groupMoreBody')}
            onPress={() => router.push('/group')}
          />
          <Setting
            icon={Compass}
            title={tr('aroundTitle')}
            body={tr('aroundMoreBody')}
            onPress={() => router.push('/around')}
          />
          <Setting
            icon={LifeBuoy}
            title={tr('helpTitle')}
            body={tr('helpMoreBody')}
            onPress={() => router.push('/help')}
          />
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

function SettingSwitch({
  icon: Icon,
  title,
  body,
  value,
  onChange,
}: {
  icon: typeof Moon
  title: string
  body: string
  value: boolean
  onChange: (on: boolean) => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.setting}>
      <Icon size={20} color={t.colors.accent} strokeWidth={1.7} />
      <View style={styles.copy}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingBody}>{body}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: t.colors.sunken, true: t.colors.brand }}
        thumbColor={t.colors.surface}
        accessibilityLabel={title}
      />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.bg },
    content: { paddingHorizontal: 22, paddingTop: 13, paddingBottom: 25 },
    eyebrow: { ...text.overline, color: t.colors.accent },
    title: { ...text.display, color: t.colors.text, marginTop: 10, marginBottom: 22 },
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
    // The university's emblem at its generated proportions (168 x 126).
    mark: { width: 60, height: 45 },
    copy: { flex: 1 },
    welcomeTitle: { ...text.display, fontSize: 24, lineHeight: 32, color: t.colors.text },
    subtitle: { ...text.small, color: t.colors.textMuted, marginTop: 5 },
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
      minHeight: 72,
      backgroundColor: t.colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: t.colors.border,
    },
    settingTitle: { ...text.bodyMd, color: t.colors.text },
    settingBody: { ...text.small, color: t.colors.textMuted, marginTop: 4 },
    control: { padding: 14, backgroundColor: t.colors.surface },
    reset: { paddingHorizontal: 10, paddingVertical: 6 },
    resetText: { ...text.smallMd, color: t.colors.accent },
    footer: { ...text.caption, letterSpacing: 0.8, lineHeight: 20, color: t.colors.textMuted, textAlign: 'center' },
  })
