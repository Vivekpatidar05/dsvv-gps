import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Easing, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Camera, Flashlight, FlashlightOff, QrCode, TriangleAlert } from 'lucide-react-native'
import { parseScannedCode } from '@/lib/deeplink'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'

export default function ScanScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [rejected, setRejected] = useState<string | null>(null)

  /**
   * The camera fires onBarcodeScanned continuously while a code is in frame —
   * many times a second. Without a lock, one sign would push a dozen copies of
   * the same screen onto the stack.
   */
  const lockedRef = useRef(false)

  // Re-arm when returning to this screen, so a second scan works after the
  // visitor navigates back from a building.
  useFocusEffect(
    useCallback(() => {
      lockedRef.current = false
      setRejected(null)
      return () => {
        lockedRef.current = true
      }
    }, []),
  )

  function handleScan({ data }: { data: string }) {
    if (lockedRef.current) return

    const target = parseScannedCode(data)

    if (!target) {
      // Not ours. Say so and stay open rather than silently ignoring it —
      // a visitor pointing at the wrong sticker deserves to know.
      setRejected(data.slice(0, 60))
      return
    }

    lockedRef.current = true
    setRejected(null)

    if (target.kind === 'checkin') {
      router.replace('/checkin')
      return
    }

    if (target.kind === 'record') {
      router.replace('/record-path')
      return
    }

    router.replace({
      pathname: target.kind === 'building' ? '/building/[slug]' : '/spot/[slug]',
      params: { slug: target.slug },
    })
  }

  if (!permission) {
    return <View style={styles.black} />
  }

  if (!permission.granted) {
    const blocked = !permission.canAskAgain

    return (
      <SafeAreaView style={styles.permission} edges={['top']}>
          <View style={styles.permIcon}>
            <Camera size={26} color={t.colors.accent} />
          </View>
          <Text style={styles.permTitle}>Camera access needed</Text>
          <Text style={styles.permBody}>
            The signboards around campus carry a QR code. Scanning one opens that place with its
            photos and audio guide.
          </Text>

          <Pressable
            style={styles.permButton}
            onPress={() => (blocked ? Linking.openSettings() : requestPermission())}
          >
            <Text style={styles.permButtonText}>
              {blocked ? 'Open settings' : 'Allow camera'}
            </Text>
          </Pressable>

          {blocked && (
            <Text style={styles.permHint}>
              Camera access was declined earlier, so it has to be re-enabled in Android settings.
            </Text>
          )}
      </SafeAreaView>
    )
  }

  return (
    <View style={styles.black}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleScan}
        />

        {/* Framing guide. Purely visual — the scanner reads the whole frame,
            but people aim better when given a target. */}
        <View style={styles.overlay} pointerEvents="none">
          <ScanFrame />
        </View>

        <SafeAreaView style={styles.bottom} edges={['bottom']}>
          {rejected ? (
            <View style={styles.rejected}>
              <TriangleAlert size={16} color={t.colors.onBrand} />
              <Text style={styles.rejectedText} numberOfLines={2}>
                That is not a DSVV GPS code. Look for the saffron and indigo signboard.
              </Text>
            </View>
          ) : (
            <View style={styles.hint}>
              <QrCode size={16} color={t.colors.onBrand} />
              <Text style={styles.hintText}>
                Point the camera at the code on a campus signboard
              </Text>
            </View>
          )}

          <Pressable
            style={styles.torch}
            onPress={() => setTorch((on) => !on)}
            accessibilityLabel={torch ? 'Turn off torch' : 'Turn on torch'}
          >
            {torch ? (
              <FlashlightOff size={20} color={t.colors.text} />
            ) : (
              <Flashlight size={20} color={t.colors.text} />
            )}
            <Text style={styles.torchText}>{torch ? 'Torch off' : 'Torch'}</Text>
          </Pressable>
      </SafeAreaView>

      <SafeAreaView style={styles.titleBar} edges={['top']} pointerEvents="none">
        <Text style={styles.title}>Scan a QR code</Text>
      </SafeAreaView>
    </View>
  )
}

const FRAME = 240

/**
 * Corner brackets with a saffron line sweeping between them.
 *
 * A static square reads as decoration and people hold the phone still waiting
 * for something to happen. A line that keeps moving says the camera is looking,
 * which is the whole message this screen needs to deliver.
 */
function ScanFrame() {
  const styles = useThemedStyles(makeStyles)
  const travel = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(travel, {
          toValue: 1,
          duration: 1900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(travel, {
          toValue: 0,
          duration: 1900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [travel])

  return (
    <View style={styles.frame}>
      <View style={[styles.corner, styles.cornerTopLeft]} />
      <View style={[styles.corner, styles.cornerTopRight]} />
      <View style={[styles.corner, styles.cornerBottomLeft]} />
      <View style={[styles.corner, styles.cornerBottomRight]} />

      <Animated.View
        style={[
          styles.sweep,
          {
            opacity: travel.interpolate({
              inputRange: [0, 0.1, 0.9, 1],
              outputRange: [0.2, 1, 1, 0.2],
            }),
            transform: [
              {
                translateY: travel.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, FRAME - 11],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  black: {
    flex: 1,
    backgroundColor: '#000',
  },
  titleBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 17,
    color: t.colors.onBrand,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: { width: FRAME, height: FRAME },
  corner: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderColor: t.colors.accent,
    borderWidth: 4,
  },
  cornerTopLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: radius.xl },
  cornerTopRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: radius.xl },
  cornerBottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: radius.xl },
  cornerBottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: radius.xl },
  sweep: {
    position: 'absolute',
    left: 6,
    right: 6,
    height: 3,
    borderRadius: 2,
    backgroundColor: t.colors.accent,
    shadowColor: t.colors.accent,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  hintText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: t.colors.onBrand,
  },
  rejected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.danger,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rejectedText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: t.colors.onBrand,
  },
  torch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  torchText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: t.colors.text,
  },
  permission: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: t.colors.bg,
  },
  permIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: t.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permTitle: {
    fontFamily: fonts.heading,
    fontSize: 19,
    color: t.colors.text,
    marginTop: spacing.lg,
  },
  permBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  permButton: {
    backgroundColor: t.colors.brandDeep,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    marginTop: spacing.xl,
  },
  permButtonText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: t.colors.onBrand,
  },
  permHint: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: t.colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
})
