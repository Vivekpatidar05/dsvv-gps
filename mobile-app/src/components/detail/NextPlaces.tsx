import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ChevronRight } from 'lucide-react-native'
import { useLearning } from '@/hooks/useLearning'
import { usePlaces } from '@/hooks/usePlaces'
import { nextPlacesFrom } from '@/lib/learning'
import { distanceMetres, type LatLng } from '@/lib/geo'
import { usePace } from '@/lib/pace-store'
import { useI18n, useLocalised } from '@/lib/i18n'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { SectionTitle } from '@/components/DetailScaffold'

/** Straight lines understate a walk; this is the same allowance the planner uses. */
const DETOUR = 1.3

/**
 * "Visitors often go next": where people went after this place, learned from
 * anonymous visits (see lib/learning.ts). Hidden until enough visits stand
 * behind it — the database only reports a move seen at least twice.
 */
export function NextPlaces({ placeId, from }: { placeId: string; from: LatLng }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const { transitions } = useLearning()
  const { places } = usePlaces()
  const pace = usePace()

  const next = nextPlacesFrom(transitions, placeId, 3)
    .map((entry) => ({ entry, place: places.find((place) => place.id === entry.id) }))
    .filter((item): item is { entry: (typeof item)['entry']; place: NonNullable<(typeof item)['place']> } =>
      item.place !== undefined,
    )

  if (next.length === 0) return null

  return (
    <View>
      <SectionTitle>{tr('nextPlacesTitle')}</SectionTitle>
      <View style={styles.list}>
        {next.map(({ entry, place }) => {
          const minutes = Math.max(1, Math.round((distanceMetres(from, place) * DETOUR) / pace / 60))
          return (
            <Pressable
              key={place.id}
              style={styles.row}
              disabled={!place.slug}
              onPress={() =>
                place.slug &&
                router.push({
                  pathname: place.kind === 'building' ? '/building/[slug]' : '/spot/[slug]',
                  params: { slug: place.slug },
                })
              }
              accessibilityRole={place.slug ? 'button' : undefined}
            >
              <View style={styles.copy}>
                <Text style={styles.name}>{localised(place.name, place.nameHi) ?? place.name}</Text>
                <Text style={styles.meta}>
                  {tr('nextPlaceShare', { percent: Math.round(entry.share * 100) })} ·{' '}
                  {tr('minWalk', { n: minutes })}
                </Text>
              </View>
              {place.slug && <ChevronRight size={16} color={t.colors.textMuted} />}
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    list: {
      backgroundColor: t.colors.surface,
      borderRadius: 18,
      paddingHorizontal: 16,
      ...t.shadow.soft,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.colors.border,
    },
    copy: { flex: 1 },
    name: { ...text.bodyMd, color: t.colors.text },
    meta: { ...text.caption, color: t.colors.textMuted, marginTop: 2 },
  })
