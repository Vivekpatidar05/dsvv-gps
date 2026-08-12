import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import {
  ChevronRight,
  CloudDownload,
  Footprints,
  Compass,
  Info,
  MapPin,
  ShieldCheck,
  Volume2,
} from 'lucide-react-native'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

export default function AboutScreen() {
  const router = useRouter()

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.logoMark}>
            <MapPin size={22} color={colors.white} strokeWidth={2.5} />
          </View>
          <Text style={styles.title}>DSVV GPS</Text>
          <Text style={styles.subtitle}>
            Dev Sanskriti Vishwavidyalaya, Haridwar
          </Text>
        </View>

        <Text style={styles.lede}>
          A guide to a 93-acre campus: find any building, hear its story in three languages, and
          walk there without asking directions.
        </Text>

        <Text style={styles.sectionTitle}>What you can do</Text>
        <Feature
          icon={MapPin}
          title="Find any place"
          body="Every building and heritage site, colour-coded on the map or listed nearest-first."
        />
        <Feature
          icon={Compass}
          title="Walk there"
          body="A route on the map, or a camera view with an arrow pointing the way."
        />
        <Feature
          icon={Volume2}
          title="Listen as you go"
          body="Audio guides in English, Hindi and Sanskrit, read aloud on your phone."
        />

        <Text style={styles.sectionTitle}>Settings</Text>

        <Pressable style={styles.link} onPress={() => router.push('/offline')}>
          <View style={styles.linkIcon}>
            <CloudDownload size={18} color={colors.indigo} />
          </View>
          <View style={styles.linkBody}>
            <Text style={styles.linkTitle}>Offline use</Text>
            <Text style={styles.linkText}>Download the campus map before you set off</Text>
          </View>
          <ChevronRight size={18} color={colors.muted} />
        </Pressable>

        <Pressable style={[styles.link, styles.spaced]} onPress={() => router.push('/record-path')}>
          <View style={styles.linkIcon}>
            <Footprints size={18} color={colors.indigo} />
          </View>
          <View style={styles.linkBody}>
            <Text style={styles.linkTitle}>Record a campus path</Text>
            <Text style={styles.linkText}>
              Walk a route to map it — for paths hidden under trees
            </Text>
          </View>
          <ChevronRight size={18} color={colors.muted} />
        </Pressable>

        <View style={styles.privacy}>
          <ShieldCheck size={18} color={colors.teal} />
          <Text style={styles.privacyText}>
            This app collects nothing that identifies you. Gate check-ins and building views are
            counted anonymously — no name, no account, no device identifier.
          </Text>
        </View>

        <Pressable
          style={styles.credit}
          onPress={() => Linking.openURL('https://www.dsvv.ac.in').catch(() => undefined)}
        >
          <Info size={14} color={colors.muted} />
          <Text style={styles.creditText}>dsvv.ac.in</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  )
}

function Feature({
  icon: Icon,
  title,
  body,
}: {
  icon: typeof MapPin
  title: string
  body: string
}) {
  return (
    <View style={styles.feature}>
      <View style={styles.featureIcon}>
        <Icon size={18} color={colors.saffron} />
      </View>
      <View style={styles.featureBody}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureText}>{body}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  hero: { alignItems: 'center', paddingVertical: spacing.lg },
  logoMark: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.saffron,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, marginTop: spacing.md },
  subtitle: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 2 },
  lede: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: colors.ink,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  feature: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.saffronLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureBody: { flex: 1 },
  featureTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  featureText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    marginTop: 1,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadow.soft,
  },
  linkIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: '#241E5C14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkBody: { flex: 1 },
  linkTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  linkText: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginTop: 1 },
  spaced: { marginTop: spacing.md },
  privacy: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: '#0F7A5F14',
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.xl,
  },
  privacyText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink,
  },
  credit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.xl,
  },
  creditText: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
})
