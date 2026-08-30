import { forwardRef, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { Footprints, MapPin, Route } from 'lucide-react-native'
import { fonts, glyphFor, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { Button, ButtonRow } from '@/components/ui/Button'
import { GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'
import { formatDistance } from '@/lib/geo'
import type { Place } from '@/lib/places'

/** Brisk visitor pace, in metres per minute — matches the navigation screen. */
const WALK_METRES_PER_MIN = 80

const KIND_LABELS: Record<Place['kind'], string> = {
  building: 'Campus building',
  spot: 'Heritage site',
  photo: 'Photo spot',
}

/**
 * The sheet that rises when a map pin is tapped.
 *
 * Draggable with real gesture physics rather than a fixed card: the peek
 * height answers "what is this and how far", and pulling it up reveals the
 * description without leaving the map. Closing is a downward flick — the
 * gesture a visitor will try first, because every map app has taught it.
 *
 * Distance is shown along the campus paths when a route exists, and as a
 * straight line only as a fallback — a courtyard 40 m away across a hedge is
 * a 200 m walk, and the number on this card is a promise about the walk.
 */
export const PlaceSheet = forwardRef<
  BottomSheet,
  {
    place: Place
    /** Straight-line metres from the visitor, if their position is known. */
    metres: number | null
    /** Metres along the campus path network, when a route was found. */
    routeMetres: number | null
    onClose: () => void
    onNavigate: () => void
    onDetails: () => void
  }
>(function PlaceSheet({ place, metres, routeMetres, onClose, onNavigate, onDetails }, ref) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)

  const snapPoints = useMemo(() => [332, '62%'] as const, [])

  const walkMetres = routeMetres ?? metres
  const walkMins =
    walkMetres !== null ? Math.max(1, Math.round(walkMetres / WALK_METRES_PER_MIN)) : null

  const tone = place.kind === 'building' ? t.categoryColor(place.category ?? '') : t.spotColor

  return (
    <BottomSheet
      ref={ref}
      snapPoints={snapPoints as unknown as (string | number)[]}
      enablePanDownToClose
      onClose={onClose}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}
      style={styles.shadowHost}
    >
      <BottomSheetScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.banner}>
          {place.coverPhoto ? (
            <CoverImage uri={place.coverPhoto} recyclingKey={place.id} />
          ) : (
            <GradientView
              colors={
                place.kind === 'spot' ? t.gradients.saffron : t.categoryGradient(place.category)
              }
              style={styles.bannerFill}
            >
              <Text style={styles.glyph}>{glyphFor(place.category)}</Text>
            </GradientView>
          )}

          {/* The two facts a walker needs, floated over the photo so the peek
              height carries everything: what kind of place, and how far. */}
          <View style={styles.bannerTopRow}>
            <View style={[styles.chip, { backgroundColor: t.colors.raised }]}>
              <View style={[styles.chipDot, { backgroundColor: tone }]} />
              <Text style={styles.chipText}>
                {place.category ?? KIND_LABELS[place.kind]}
              </Text>
            </View>
          </View>

          {walkMins !== null && walkMetres !== null && (
            <View style={styles.bannerBottomRow}>
              <View style={[styles.chip, { backgroundColor: t.colors.raised }]}>
                {routeMetres !== null ? (
                  <Route size={12} color={t.colors.brand} />
                ) : (
                  <Footprints size={12} color={t.colors.brand} />
                )}
                <Text style={styles.chipText}>
                  {walkMins} min walk · {formatDistance(walkMetres)}
                </Text>
              </View>
            </View>
          )}
        </View>

        <Text style={styles.name} numberOfLines={2}>
          {place.name}
        </Text>
        <View style={styles.metaRow}>
          <MapPin size={13} color={t.colors.textMuted} />
          <Text style={styles.metaText}>
            {KIND_LABELS[place.kind]}
            {routeMetres !== null ? ' · route shown on the map' : ''}
          </Text>
        </View>

        <ButtonRow>
          {place.slug !== null && (
            <Button
              label="Details"
              variant="secondary"
              onPress={onDetails}
              style={styles.flexOne}
            />
          )}
          <Button
            label="Navigate"
            variant="primary"
            icon={<Route size={16} color={t.colors.onBrand} />}
            onPress={onNavigate}
            style={styles.flexWide}
          />
        </ButtonRow>

        {place.shortDesc ? (
          <>
            <Text style={styles.aboutTitle}>About this place</Text>
            <Text style={styles.about}>{place.shortDesc}</Text>
          </>
        ) : null}
      </BottomSheetScrollView>
    </BottomSheet>
  )
})

const makeStyles = (t: Theme) => StyleSheet.create({
  sheet: {
    backgroundColor: t.colors.raised,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  handle: { backgroundColor: t.colors.borderStrong, width: 44 },
  shadowHost: { ...t.shadow.lift },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  banner: {
    height: 136,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: t.colors.sunken,
  },
  bannerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 44 },
  bannerTopRow: { position: 'absolute', top: spacing.sm, left: spacing.sm },
  bannerBottomRow: { position: 'absolute', bottom: spacing.sm, left: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md - 2,
    height: 26,
    ...t.shadow.soft,
  },
  chipDot: { width: 7, height: 7, borderRadius: 3.5 },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 11.5, color: t.colors.text },
  name: {
    fontFamily: fonts.heading,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.4,
    color: t.colors.text,
    marginTop: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    marginBottom: spacing.lg,
  },
  metaText: { fontFamily: fonts.body, fontSize: 12.5, color: t.colors.textMuted },
  flexOne: { flex: 1 },
  flexWide: { flex: 1.5 },
  aboutTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    color: t.colors.text,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  about: { fontFamily: fonts.body, fontSize: 14, lineHeight: 22, color: t.colors.textMuted },
})
