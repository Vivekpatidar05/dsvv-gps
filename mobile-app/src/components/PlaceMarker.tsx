import { memo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Building2, Camera, Landmark } from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { colors, gradientFor, gradients, shadow } from '@/lib/theme'
import { GradientView } from '@/components/ui/Gradient'
import type { Place } from '@/lib/places'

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
        accessibilityLabel={place.name}
      >
        <GradientView
          colors={
            place.kind === 'building'
              ? gradientFor(place.category)
              : place.kind === 'spot'
                ? gradients.saffron
                : gradients.violet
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
          <Icon size={selected ? 20 : 16} color={colors.white} strokeWidth={2.6} />
        </GradientView>
      </Pressable>
    </Mapbox.MarkerView>
  )
})

const styles = StyleSheet.create({
  pin: {
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: colors.white,
    overflow: 'hidden',
    ...shadow.lift,
  },
})
