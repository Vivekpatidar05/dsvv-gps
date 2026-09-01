import { useState } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { ImageOff, X } from 'lucide-react-native'
import { toThumbnailUrl } from '@/lib/details'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'
import { IconButton } from '@/components/ui/Button'
import { CoverImage } from '@/components/ui/CoverImage'
import { ZoomableImage } from '@/components/ui/ZoomableImage'

/**
 * The photo tab: a two-column grid that opens into a full-screen pager.
 *
 * The grid loads thumbnails and the viewer loads full-size, so browsing a
 * gallery costs about 20 KB a picture instead of 200 KB — the reason the
 * uploader generates both sizes. Only what a visitor actually opens is paid
 * for at full quality.
 *
 * Dimensions come from `useWindowDimensions`, not a module-level snapshot: a
 * snapshot taken at import time is wrong on any phone whose window was not
 * final yet, and the grid then overflows or underfills on exactly those
 * devices.
 */
export function PhotoGallery({ photos }: { photos: string[] }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const { width, height } = useWindowDimensions()
  const [openAt, setOpenAt] = useState<number | null>(null)
  const [page, setPage] = useState(0)
  // While a photo is zoomed the pager must not steal horizontal drags.
  const [zoomed, setZoomed] = useState(false)

  const cell = (width - spacing.lg * 2 - spacing.sm) / 2

  if (photos.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <ImageOff size={22} color={t.colors.textMuted} />
        </View>
        <Text style={styles.emptyText}>{tr('noPhotosYet')}</Text>
      </View>
    )
  }

  return (
    <>
      <View style={styles.grid}>
        {photos.map((url, index) => (
          <Pressable
            key={url}
            onPress={() => {
              setOpenAt(index)
              setPage(index)
            }}
            style={({ pressed }) => [
              styles.cell,
              { width: cell, height: cell * 0.78 },
              pressed && styles.pressed,
            ]}
          >
            {/* Older uploads have no thumbnail; CoverImage falls back to
                the full image rather than leaving a hole in the grid. */}
            <CoverImage
              uri={toThumbnailUrl(url)}
              fallbackUri={url}
              recyclingKey={url}
            />
          </Pressable>
        ))}
      </View>

      <Modal
        visible={openAt !== null}
        transparent={false}
        animationType="fade"
        onRequestClose={() => {
          setOpenAt(null)
          setZoomed(false)
        }}
        statusBarTranslucent
      >
        {/*
          A Modal is its own native window on Android, outside the app root's
          GestureHandlerRootView — without this inner root, the pinch and
          double-tap gestures inside are silently never delivered, which is
          exactly the "photos don't zoom" bug this fixes.
        */}
        <GestureHandlerRootView style={styles.viewer}>
          <ScrollView
            horizontal
            pagingEnabled
            scrollEnabled={!zoomed}
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: (openAt ?? 0) * width, y: 0 }}
            onMomentumScrollEnd={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
              setPage(Math.round(event.nativeEvent.contentOffset.x / width))
              setZoomed(false)
            }}
          >
            {photos.map((url, index) => (
              <View key={url} style={[styles.slide, { width, height }]}>
                {/* Pinch, pan and double-tap — the grammar every phone
                    gallery has taught. */}
                <ZoomableImage
                  uri={url}
                  width={width}
                  height={height * 0.8}
                  active={openAt !== null && page === index}
                  panEnabled={zoomed}
                  onZoomChange={setZoomed}
                />
              </View>
            ))}
          </ScrollView>

          <View style={styles.viewerBar}>
            <IconButton
              onPress={() => {
                setOpenAt(null)
                setZoomed(false)
              }}
              tone="blur"
              label="Close photos"
            >
              <X size={20} color={t.colors.text} />
            </IconButton>
            <View style={styles.counter}>
              <Text style={styles.counterText}>
                {tr('nOfM', { n: page + 1, m: photos.length })}
              </Text>
            </View>
          </View>
        </GestureHandlerRootView>
      </Modal>
    </>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  cell: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: t.colors.border,
  },
  pressed: { opacity: 0.85 },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: t.colors.textMuted,
    marginTop: spacing.md,
  },
  viewer: { flex: 1, backgroundColor: '#000' },
  slide: { alignItems: 'center', justifyContent: 'center' },
  viewerBar: {
    position: 'absolute',
    top: 48,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  /**
   * The viewer's ground is always black, in either mode, so this pill is
   * always light with dark text on it — reading the mode here would give a
   * dark pill on a black screen.
   */
  counter: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  counterText: { fontFamily: fonts.bodySemi, fontSize: 13, color: '#12102B' },
})
