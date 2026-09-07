import { memo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Building2, Camera, Landmark } from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { GradientView } from '@/components/ui/Gradient'
import { Pulse } from '@/components/ui/Motion'
import type { Place } from '@/lib/places'
import { useLocalised } from '@/lib/i18n'

const ICONS = {
  building: Building2,
  spot: Landmark,
  photo: Camera,
} as const

/**
 * A single pin.
 *
 * MarkerView renders real React views, which is what lets the pin use the
 * design system directly rather than a pre-rendered sprite sheet. That costs
 * more per marker than a symbol layer would, which is fine at campus scale —
 * a few dozen pins — but is the thing to change first if the map ever slows
 * down with hundreds.
 */
export const PlaceMarker = memo(function PlaceMarker({
  place,
  selected,
  onPress,
}: {
  place: Place
  selected: boolean
  onPress: (place: Place) => void
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const localised = useLocalised()
  const Icon = ICONS[place.kind]
  const size = selected ? 42 : 32

  return (
    <Mapbox.MarkerView
      id={place.id}
      coordinate={[place.longitude, place.latitude]}
      anchor={{ x: 0.5, y: 0.5 }}
      allowOverlap
    >
      <Pressable
        onPress={() => onPress(place)}
        // Pins are small; a generous hit area stops a visitor jabbing at the
        // screen while walking.
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={localised(place.name, place.nameHi) ?? place.name}
      >
        {/* A ring that breathes outwards, so the chosen pin is findable
            again after the map has moved. */}
        <Pulse active={selected} style={styles.pulse}>
          <View style={[styles.pulseRing, { backgroundColor: place.color }]} />
        </Pulse>

        <GradientView
          colors={
            place.kind === 'building'
              ? t.categoryGradient(place.category)
              : place.kind === 'spot'
                ? t.gradients.saffron
                : t.gradients.violet
          }
          style={[
            styles.pin,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: selected ? 3.5 : 2.5,
            },
          ]}
        >
          <Icon size={selected ? 20 : 16} color={t.colors.onBrand} strokeWidth={2.6} />
        </GradientView>
      </Pressable>
    </Mapbox.MarkerView>
  )
})

const makeStyles = (t: Theme) => StyleSheet.create({
  pulse: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: { width: '100%', height: '100%', borderRadius: 999 },
  pin: {
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: t.colors.onBrand,
    overflow: 'hidden',
    ...t.shadow.lift,
  },
})
