import { useState } from 'react'
import { Alert, Pressable, StyleSheet, type ViewStyle } from 'react-native'
import { Bookmark } from 'lucide-react-native'
import { useTheme } from '@/lib/ThemeContext'
import { useI18n, useLocalised } from '@/lib/i18n'
import type { Place } from '@/lib/places'
import { placeKey, useSavedPlaces } from '@/lib/saved-places'

export function SavePlaceButton({
  place,
  style,
  overPhoto = false,
}: {
  place: Place
  style?: ViewStyle
  overPhoto?: boolean
}) {
  const t = useTheme()
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const saved = useSavedPlaces()
  const [busy, setBusy] = useState(false)
  const selected = saved.places.some((item) => placeKey(item) === placeKey(place))
  // Over a photograph the colour comes from the photo tokens, not the page
  // palette: `accent` is a dark saffron in pearl mode, and a saved bookmark
  // drawn in it on a scrimmed photo was very nearly invisible.
  const color = overPhoto
    ? selected
      ? t.colors.onPhotoAccent
      : t.colors.onPhoto
    : selected
      ? t.colors.accent
      : t.colors.textMuted

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr(selected ? 'unsavePlace' : 'savePlace', {
        name: localised(place.name, place.nameHi) ?? place.name,
      })}
      accessibilityState={{ selected, disabled: busy || !saved.ready, busy }}
      disabled={busy || !saved.ready}
      onPress={() => {
        setBusy(true)
        void saved
          .toggle(place)
          .catch(() => Alert.alert(tr('saveFailed')))
          .finally(() => setBusy(false))
      }}
      style={[
        styles.button,
        overPhoto && {
          backgroundColor: t.colors.photoChip,
          borderWidth: 1,
          borderColor: t.colors.photoChipBorder,
        },
        style,
      ]}
    >
      <Bookmark size={20} color={color} fill={selected ? color : 'transparent'} strokeWidth={1.7} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
