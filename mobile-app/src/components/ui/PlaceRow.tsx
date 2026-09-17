import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Footprints } from 'lucide-react-native'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { fonts, type Theme } from '@/lib/theme'
import { categoryKey, useI18n, useLocalised } from '@/lib/i18n'
import { formatDistance } from '@/lib/geo'
import type { Place } from '@/lib/places'
import { toThumbnailUrl } from '@/lib/details'
import { CoverImage } from './CoverImage'
import { CategoryIcon } from './CategoryIcon'
import { PressCard } from './Motion'
import { SavePlaceButton } from './SavePlaceButton'

export function PlaceRow({ place, metres }: { place: Place; metres?: number | null }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const cat = categoryKey(place.category)
  return (
    <View style={styles.row}>
      <PressCard
        style={styles.open}
        onPress={() => {
          if (place.slug)
            router.push({
              pathname: place.kind === 'spot' ? '/spot/[slug]' : '/building/[slug]',
              params: { slug: place.slug },
            })
        }}
      >
        <View style={styles.photo}>
          {place.coverPhoto ? (
            <CoverImage
              uri={toThumbnailUrl(place.coverPhoto)}
              fallbackUri={place.coverPhoto}
              recyclingKey={place.id}
            />
          ) : (
            <CategoryIcon category={place.category} size={27} color={t.colors.accent} />
          )}
        </View>
        <View style={styles.copy}>
          <Text style={styles.name} numberOfLines={2}>
            {localised(place.name, place.nameHi)}
          </Text>
          <Text style={styles.meta} numberOfLines={2}>
            {cat ? tr(cat) : tr('placeWord')}
            {place.shortDesc ? ` · ${localised(place.shortDesc, place.shortDescHi)}` : ''}
          </Text>
          {metres != null && (
            <View style={styles.distance}>
              <Footprints size={11} color={t.colors.accent} />
              <Text style={styles.meta}>{formatDistance(metres)}</Text>
            </View>
          )}
        </View>
      </PressCard>
      <SavePlaceButton place={place} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingVertical: 13,
      borderBottomWidth: 1,
      borderColor: t.colors.border,
    },
    open: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 },
    photo: {
      width: 64,
      height: 67,
      borderRadius: 12,
      backgroundColor: t.colors.surfaceAlt,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1, minWidth: 0 },
    name: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 19, color: t.colors.text },
    meta: {
      fontFamily: fonts.body,
      fontSize: 10,
      lineHeight: 16,
      color: t.colors.textMuted,
      marginTop: 4,
    },
    distance: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  })
