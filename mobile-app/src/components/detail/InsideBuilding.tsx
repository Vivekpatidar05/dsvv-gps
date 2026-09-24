import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { DoorOpen } from 'lucide-react-native'
import { useIndoor } from '@/hooks/useCampusExtras'
import { DESTINATION_KINDS } from '@/lib/indoor-labels'
import { useI18n } from '@/lib/i18n'
import { text, type Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { SectionTitle } from '@/components/DetailScaffold'
import { Button } from '@/components/ui/Button'

/**
 * "Inside this building": shown only once staff have mapped rooms in it on
 * the dashboard, and then leads to the indoor map and directions to a room.
 */
export function InsideBuilding({ buildingId, slug }: { buildingId: string; slug: string }) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const { byBuilding } = useIndoor()
  const indoor = byBuilding.get(buildingId)
  const rooms = indoor ? indoor.places.filter((place) => DESTINATION_KINDS.has(place.kind)).length : 0

  if (rooms === 0) return null

  return (
    <View>
      <SectionTitle>{tr('insideTitle')}</SectionTitle>
      <View style={styles.card}>
        <DoorOpen size={22} color={t.colors.accent} strokeWidth={1.7} />
        <View style={styles.copy}>
          <Text style={styles.body}>{tr('insideBody')}</Text>
          <Text style={styles.meta}>{tr('insideRooms', { count: rooms })}</Text>
        </View>
      </View>
      <Button
        label={tr('openIndoorMap')}
        variant="secondary"
        onPress={() => router.push({ pathname: '/indoor/[slug]', params: { slug } })}
        fullWidth
        style={styles.button}
      />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'flex-start',
      backgroundColor: t.colors.surface,
      borderRadius: 18,
      padding: 16,
      ...t.shadow.soft,
    },
    copy: { flex: 1 },
    body: { ...text.small, color: t.colors.text },
    meta: { ...text.caption, color: t.colors.textMuted, marginTop: 4 },
    button: { marginTop: 10 },
  })
