import { StyleSheet, Text, View } from 'react-native'
import { TriangleAlert } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

/**
 * Shown in place of the whole app when required configuration is missing.
 *
 * Rendered from the root layout rather than a screen, so a build with no keys
 * explains itself wherever the visitor lands — including a deep link straight
 * to a building, which never touches the map.
 */
export function SetupNeeded({ missing }: { missing: string[] }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.screen}>
      <View style={styles.icon}>
        <TriangleAlert size={26} color={t.colors.accent} />
      </View>

      <Text style={styles.title}>Setup needed</Text>
      <Text style={styles.body}>
        This build has no connection details. In development, copy
        mobile-app/.env.example to mobile-app/.env and fill it in. For a release
        build, the values come from EAS.
      </Text>

      {missing.map((name) => (
        <Text key={name} style={styles.code}>
          {name}
        </Text>
      ))}
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: t.colors.bg,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: t.colors.text,
    marginTop: spacing.lg,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  code: {
    fontFamily: 'monospace',
    fontSize: 12,
    color: t.colors.text,
    backgroundColor: t.colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
})
