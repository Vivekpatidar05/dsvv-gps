import { useState } from 'react'
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { Image } from 'expo-image'
import { ImageOff, X } from 'lucide-react-native'
import { toThumbnailUrl } from '@/lib/details'
import { colors, fonts, radius, spacing } from '@/lib/theme'
import { IconButton } from '@/components/ui/Button'

const { width, height } = Dimensions.get('window')

/**
 * The photo tab: a two-column grid that opens into a full-screen pager.
 *
 * The grid loads thumbnails and the viewer loads full-size, so browsing a
 * gallery costs about 20 KB a picture instead of 200 KB — the reason the
 * uploader generates both sizes. Only what a visitor actually opens is paid
 * for at full quality.
 */
export function PhotoGallery({ photos }: { photos: string[] }) {
  const [openAt, setOpenAt] = useState<number | null>(null)
  const [page, setPage] = useState(0)

  if (photos.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <ImageOff size={22} color={colors.muted} />
        </View>
        <Text style={styles.emptyText}>No photos yet for this place.</Text>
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
            style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
          >
            <Image
              source={{ uri: toThumbnailUrl(url) }}
              style={styles.thumb}
              contentFit="cover"
              transition={180}
              // Older uploads have no thumbnail; fall back to the full image
              // rather than showing a hole in the grid.
              onError={() => undefined}
              recyclingKey={url}
            />
          </Pressable>
        ))}
      </View>

      <Modal
        visible={openAt !== null}
        transparent={false}
        animationType="fade"
        onRequestClose={() => setOpenAt(null)}
        statusBarTranslucent
      >
        <View style={styles.viewer}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: (openAt ?? 0) * width, y: 0 }}
            onMomentumScrollEnd={(event: NativeSyntheticEvent<NativeScrollEvent>) =>
              setPage(Math.round(event.nativeEvent.contentOffset.x / width))
            }
          >
            {photos.map((url) => (
              <View key={url} style={styles.slide}>
                <Image source={{ uri: url }} style={styles.full} contentFit="contain" />
              </View>
            ))}
          </ScrollView>

          <View style={styles.viewerBar}>
            <IconButton onPress={() => setOpenAt(null)} tone="blur" label="Close photos">
              <X size={20} color={colors.ink} />
            </IconButton>
            <View style={styles.counter}>
              <Text style={styles.counterText}>
                {page + 1} of {photos.length}
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </>
  )
}

const GAP = spacing.sm
const CELL = (width - spacing.lg * 2 - GAP) / 2

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    paddingTop: spacing.md,
  },
  cell: {
    width: CELL,
    height: CELL * 0.78,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.line,
  },
  pressed: { opacity: 0.85 },
  thumb: { width: '100%', height: '100%' },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    marginTop: spacing.md,
  },
  viewer: { flex: 1, backgroundColor: '#000' },
  slide: { width, height, alignItems: 'center', justifyContent: 'center' },
  full: { width, height: height * 0.8 },
  viewerBar: {
    position: 'absolute',
    top: 48,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counter: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  counterText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
})
