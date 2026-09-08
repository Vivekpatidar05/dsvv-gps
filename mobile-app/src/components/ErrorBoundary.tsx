import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { RotateCcw, TriangleAlert } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

/**
 * The last line of defence.
 *
 * Without one of these a single render error anywhere unmounts the whole tree
 * and leaves a blank screen with no way back — which, on a phone being handed
 * around at a demonstration, looks exactly like the app crashing. This catches
 * it, says so plainly, and offers the one action that usually works.
 *
 * A class component because that is still the only way React exposes
 * `componentDidCatch`; everything visual is delegated to a function component
 * so it can use the theme.
 *
 * Deliberately the one screen in the app that is not translated. A fallback
 * must not depend on the machinery it may be catching: if a render error ever
 * originated in the language provider, reading a translation here would throw
 * again and leave the blank screen this exists to prevent.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept for the Metro console during development; there is no crash
    // reporting service in this project and adding one would mean sending
    // visitor data off-campus.
    console.error('Unhandled render error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <Fallback
        error={this.state.error}
        onRetry={() => this.setState({ error: null })}
      />
    )
  }
}

function Fallback({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.icon}>
          <TriangleAlert size={26} color={t.colors.danger} />
        </View>

        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          The screen could not be drawn. Trying again usually clears it — your
          saved campus data is untouched.
        </Text>

        <Pressable style={styles.button} onPress={onRetry} accessibilityRole="button">
          <RotateCcw size={17} color={t.colors.onBrand} />
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>

        {/* Development only. During testing the message is the only clue
            anyone has, so it stays on screen there. In a release build it is
            printed to a visitor who cannot act on it and should not see it:
            these strings come from whatever threw, which includes PostgREST
            telling us a column name. A visitor gets the sentence above. */}
        {__DEV__ ? (
          <Text style={styles.detail} selectable>
            {error.message}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: t.colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 20,
    letterSpacing: -0.3,
    color: t.colors.text,
    textAlign: 'center',
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    maxWidth: 320,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 48,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    backgroundColor: t.colors.brand,
    marginTop: spacing.xl,
    ...t.shadow.soft,
  },
  buttonText: { fontFamily: fonts.bodySemi, fontSize: 15, color: t.colors.onBrand },
  detail: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    lineHeight: 16,
    color: t.colors.textSubtle,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
})
