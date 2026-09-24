import { forwardRef, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { Footprints, MapPin, Route } from 'lucide-react-native'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { categoryKey, useI18n, useLocalised, type StrKey } from '@/lib/i18n'
import { Button, ButtonRow } from '@/components/ui/Button'
import { GradientView } from '@/components/ui/Gradient'
import { CoverImage } from '@/components/ui/CoverImage'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { formatDistance } from '@/lib/geo'
import type { Place } from '@/lib/places'
import { usePhotoFacings } from '@/hooks/useCampusExtras'
import { photoLight, type PhotoLight } from '@/lib/sun'
import { formatClock } from '@/lib/visit-planner'

const LIGHT_KEYS: Record<NonNullable<PhotoLight['sun']>, StrKey> = {
  behind: 'lightBehind',
  facing: 'lightFacing',
  side: 'lightSide',
}

function clockOf(date: Date): string {
  return formatClock(date.getHours() * 60 + date.getMinutes())
}

/** Brisk visitor pace, in metres per minute — matches the navigation screen. */
const WALK_METRES_PER_MIN = 80

const KIND_KEYS: Record<Place['kind'], StrKey> = {
  building: 'kindBuilding',
  spot: 'kindSpot',
  photo: 'kindPhoto',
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
  const { t: tr } = useI18n()
  const localised = useLocalised()

  const snapPoints = useMemo(() => [332, '62%'] as const, [])
  const catKey = categoryKey(place.category)

  // A photo spot's golden hours today, and — once staff have recorded which
  // way its camera faces — whether the sun will be behind the photographer.
  const facings = usePhotoFacings()
  const light = useMemo(
    () =>
      place.kind === 'photo'
        ? photoLight(new Date(), place.latitude, place.longitude, facings.get(place.id) ?? null)
        : [],
    [place, facings],
  )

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
              <CategoryIcon category={place.category} size={44} color="rgba(255,255,255,0.92)" />
            </GradientView>
          )}

          {/* The two facts a walker needs, floated over the photo so the peek
              height carries everything: what kind of place, and how far. */}
          <View style={styles.bannerTopRow}>
            <View style={[styles.chip, { backgroundColor: t.colors.raised }]}>
              <View style={[styles.chipDot, { backgroundColor: tone }]} />
              <Text style={styles.chipText}>
                {catKey ? tr(catKey) : (place.category ?? tr(KIND_KEYS[place.kind]))}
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
                  {tr('minWalkDistance', { mins: walkMins, distance: formatDistance(walkMetres) })}
                </Text>
              </View>
            </View>
          )}
        </View>

        <Text style={styles.name} numberOfLines={2}>
          {localised(place.name, place.nameHi)}
        </Text>
        <View style={styles.metaRow}>
          <MapPin size={13} color={t.colors.textMuted} />
          <Text style={styles.metaText}>
            {tr(KIND_KEYS[place.kind])}
            {routeMetres !== null ? tr('routeShown') : ''}
          </Text>
        </View>

        <ButtonRow>
          {place.slug !== null && (
            <Button
              label={tr('details')}
              variant="secondary"
              onPress={onDetails}
              style={styles.flexOne}
            />
          )}
          <Button
            label={tr('navigate')}
            variant="primary"
            icon={<Route size={16} color={t.colors.onBrand} />}
            onPress={onNavigate}
            style={styles.flexWide}
          />
        </ButtonRow>

        {light.length > 0 && (
          <>
            <Text style={styles.aboutTitle}>{tr('bestLightTitle')}</Text>
            {light.map(({ window, sun }) => (
              <Text key={window.start.getTime()} style={styles.about}>
                {clockOf(window.start)} – {clockOf(window.end)} ·{' '}
                {sun ? tr(LIGHT_KEYS[sun]) : tr('goldenHour')}
              </Text>
            ))}
          </>
        )}

        {place.shortDesc ? (
          <>
            <Text style={styles.aboutTitle}>{tr('aboutPlace')}</Text>
            <Text style={styles.about}>
              {localised(place.shortDesc, place.shortDescHi)}
            </Text>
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
