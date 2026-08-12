import { Pressable, StyleSheet, Text } from 'react-native'
import { useRouter } from 'expo-router'
import { Compass } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/lib/theme'

/**
 * Opens the camera guide pointing at this place.
 *
 * Placed on the detail screen rather than the map card because this is the
 * point at which someone has decided to go somewhere — on the map they are
 * still choosing.
 */
export function GuideMeButton({
  name,
  latitude,
  longitude,
}: {
  name: string
  latitude: number
  longitude: number
}) {
  const router = useRouter()

  return (
    <Pressable
      style={styles.button}
      onPress={() =>
        router.push({
          pathname: '/ar',
          params: { name, lat: String(latitude), lng: String(longitude) },
        })
      }
    >
      <Compass size={18} color={colors.white} />
      <Text style={styles.text}>Guide me there</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.saffron,
    marginTop: spacing.lg,
  },
  text: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.white,
  },
})
