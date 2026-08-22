import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import {
  ChevronRight,
  CloudDownload,
  Compass,
  Info,
  MapPin,
  ShieldCheck,
  Volume2,
} from 'lucide-react-native'
import { fonts, radius, spacing, type Gradient } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { GradientTile, GradientView } from '@/components/ui/Gradient'
import { AppearanceToggle } from '@/components/ui/AppearanceToggle'

export default function AboutScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()

  return (
    <View style={styles.screen}>
      {/* A pushed screen now rather than a tab: the five tabs belong to things
          a visitor does on campus, and "about the app" is not one of them. */}
      <Stack.Screen options={{ title: 'About this app' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <GradientView colors={t.gradients.brand} style={styles.hero}>
          <View style={styles.logoMark}>
            <MapPin size={26} color={t.colors.onBrand} strokeWidth={2.5} />
          </View>
          <Text style={styles.title}>DSVV GPS</Text>
          <Text style={styles.subtitle}>
            Dev Sanskriti Vishwavidyalaya, Haridwar
          </Text>
        </GradientView>

        <Text style={styles.lede}>
          A guide to a 93-acre campus: find any building, hear its story in three languages, and
          walk there without asking directions.
        </Text>

        <Text style={styles.sectionTitle}>What you can do</Text>
        <Feature
          icon={MapPin}
          tint={t.gradients.teal}
          title="Find any place"
          body="Every building and heritage site, colour-coded on the map or listed nearest-first."
        />
        <Feature
          icon={Compass}
          tint={t.gradients.saffron}
          title="Walk there"
          body="A route on the map, or a camera view with an arrow pointing the way."
        />
        <Feature
          icon={Volume2}
          tint={t.gradients.violet}
          title="Listen as you go"
          body="Audio guides in English, Hindi and Sanskrit, read aloud on your phone."
        />

        <Text style={styles.sectionTitle}>Settings</Text>

        <View style={styles.setting}>
          <View style={styles.settingHead}>
            <Text style={styles.settingTitle}>Appearance</Text>
            <Text style={styles.settingText}>
              Auto follows your phone, and switches with it at sunset.
            </Text>
          </View>
          <AppearanceToggle />
        </View>

        <Pressable style={styles.link} onPress={() => router.push('/offline')}>
          <View style={styles.linkIcon}>
            <CloudDownload size={18} color={t.colors.brand} />
          </View>
          <View style={styles.linkBody}>
            <Text style={styles.linkTitle}>Offline use</Text>
            <Text style={styles.linkText}>Download the campus map before you set off</Text>
          </View>
          <ChevronRight size={18} color={t.colors.textMuted} />
        </Pressable>

        <View style={styles.privacy}>
          <ShieldCheck size={18} color={t.colors.success} />
          <Text style={styles.privacyText}>
            This app collects nothing that identifies you. Gate check-ins and building views are
            counted anonymously — no name, no account, no device identifier.
          </Text>
        </View>

        <Pressable
          style={styles.credit}
          onPress={() => Linking.openURL('https://www.dsvv.ac.in').catch(() => undefined)}
        >
          <Info size={14} color={t.colors.textMuted} />
          <Text style={styles.creditText}>dsvv.ac.in</Text>
        </Pressable>
      </ScrollView>
    </View>
  )
}

function Feature({
  icon: Icon,
  tint,
  title,
  body,
}: {
  icon: typeof MapPin
  tint: Gradient
  title: string
  body: string
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.feature}>
      <GradientTile colors={tint} size={40} radius={13}>
        <Icon size={18} color={t.colors.onBrand} />
      </GradientTile>
      <View style={styles.featureBody}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureText}>{body}</Text>
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  hero: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    borderRadius: 26,
    overflow: 'hidden',
    marginBottom: spacing.lg,
    ...t.shadow.lift,
  },
  logoMark: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.heading, fontSize: 26, color: t.colors.onBrand, marginTop: spacing.md },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.78)',
    marginTop: 2,
  },
  lede: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: t.colors.text,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  feature: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureBody: { flex: 1 },
  featureTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, color: t.colors.text },
  featureText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: t.colors.textMuted,
    marginTop: 1,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...t.shadow.soft,
  },
  setting: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.md,
    ...t.shadow.soft,
  },
  settingHead: { gap: 2 },
  settingTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: t.colors.text },
  settingText: { fontFamily: fonts.body, fontSize: 12, color: t.colors.textMuted },
  linkIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: t.colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkBody: { flex: 1 },
  linkTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, color: t.colors.text },
  linkText: { fontFamily: fonts.body, fontSize: 12, color: t.colors.textMuted, marginTop: 1 },
  privacy: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: t.colors.successSoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.xl,
  },
  privacyText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: t.colors.text,
  },
  credit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.xl,
  },
  creditText: { fontFamily: fonts.body, fontSize: 12, color: t.colors.textMuted },
})
