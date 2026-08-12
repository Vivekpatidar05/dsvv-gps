import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Image } from 'expo-image'
import { Stack, useRouter } from 'expo-router'
import {
  CameraOff,
  ChevronRight,
  Clock,
  Landmark,
  Shirt,
  TriangleAlert,
  View as View360,
} from 'lucide-react-native'
import { useTouristSpots } from '@/hooks/useTouristSpots'
import { touristCategoryLabel } from '@/lib/tourist'
import { colors, fonts, radius, shadow, spacing, touristSpotColor } from '@/lib/theme'
import type { TouristSpot } from '@/types/database'

export default function TouristModeScreen() {
  const router = useRouter()
  const { spots, loading, error, reload } = useTouristSpots()
  const [category, setCategory] = useState<string | null>(null)

  /** Only categories that actually have spots — no empty filters. */
  const categories = useMemo(
    () => [...new Set(spots.map((spot) => spot.category))],
    [spots],
  )

  const visible = useMemo(
    () => (category ? spots.filter((spot) => spot.category === category) : spots),
    [spots, category],
  )

  return (
    <>
      <Stack.Screen options={{ title: 'Tourist Mode' }} />

      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      >
        <Text style={styles.lede}>
          Temples, heritage sites and gardens across the campus — each with an audio guide you
          can listen to as you walk.
        </Text>

        {categories.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <Chip label="All" active={category === null} onPress={() => setCategory(null)} />
            {categories.map((value) => (
              <Chip
                key={value}
                label={touristCategoryLabel(value)}
                active={category === value}
                onPress={() => setCategory(value)}
              />
            ))}
          </ScrollView>
        )}

        {error && (
          <Pressable style={styles.error} onPress={reload}>
            <TriangleAlert size={16} color={colors.clay} />
            <Text style={styles.errorText}>{error} Tap to retry.</Text>
          </Pressable>
        )}

        {loading && spots.length === 0 && (
          <ActivityIndicator style={styles.loader} color={colors.indigo} />
        )}

        {!loading && !error && spots.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Landmark size={24} color={colors.saffron} />
            </View>
            <Text style={styles.emptyTitle}>Nothing published yet</Text>
            <Text style={styles.emptyBody}>
              Temples and heritage sites appear here once they are added in the admin dashboard.
            </Text>
          </View>
        )}

        {visible.map((spot) => (
          <SpotCard
            key={spot.id}
            spot={spot}
            onPress={() =>
              router.push({ pathname: '/spot/[slug]', params: { slug: spot.slug } })
            }
          />
        ))}
      </ScrollView>
    </>
  )
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  )
}

function SpotCard({ spot, onPress }: { spot: TouristSpot; onPress: () => void }) {
  return (
    <Pressable style={styles.card} onPress={onPress}>
      {spot.cover_photo ? (
        <Image source={{ uri: spot.cover_photo }} style={styles.cover} contentFit="cover" />
      ) : (
        <View style={[styles.cover, styles.coverEmpty]}>
          <Landmark size={28} color={colors.saffron} />
        </View>
      )}

      <View style={styles.cardBody}>
        <Text style={styles.category}>{touristCategoryLabel(spot.category)}</Text>
        <Text style={styles.name}>{spot.name}</Text>
        {spot.short_desc ? (
          <Text style={styles.desc} numberOfLines={2}>
            {spot.short_desc}
          </Text>
        ) : null}

        {/* The practical badges a visitor needs before setting off, not after
            arriving and being turned away. */}
        <View style={styles.badges}>
          {spot.best_visit_time ? (
            <Badge icon={Clock} text={spot.best_visit_time} tone={colors.saffron} />
          ) : null}
          {spot.dress_code ? (
            <Badge icon={Shirt} text={spot.dress_code} tone={colors.indigo} />
          ) : null}
          {!spot.photography_allowed && (
            <Badge icon={CameraOff} text="No photography" tone={colors.clay} />
          )}
          {spot.panorama_url ? (
            <Badge icon={View360} text="360° view" tone={colors.teal} />
          ) : null}
        </View>
      </View>

      <ChevronRight size={20} color={colors.muted} style={styles.chevron} />
    </Pressable>
  )
}

function Badge({
  icon: Icon,
  text,
  tone,
}: {
  icon: typeof Clock
  text: string
  tone: string
}) {
  return (
    <View style={[styles.badge, { backgroundColor: `${tone}1A` }]}>
      <Icon size={12} color={tone} />
      <Text style={[styles.badgeText, { color: tone }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  lede: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
  chips: {
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  chipActive: {
    backgroundColor: colors.indigo,
    borderColor: colors.indigo,
  },
  chipText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.muted,
  },
  chipTextActive: {
    color: colors.white,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginTop: spacing.md,
    ...shadow.soft,
  },
  cover: {
    width: 96,
    height: 122,
    backgroundColor: colors.line,
  },
  coverEmpty: {
    backgroundColor: colors.saffronLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    padding: spacing.md,
  },
  category: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: touristSpotColor,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  name: {
    fontFamily: fonts.heading,
    fontSize: 16,
    color: colors.ink,
    marginTop: 2,
  },
  desc: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    marginTop: 2,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginTop: spacing.sm,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    maxWidth: 150,
  },
  badgeText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
  },
  chevron: {
    marginRight: spacing.md,
  },
  loader: {
    marginTop: spacing.xxl,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#B23B2E14',
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  errorText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.clay,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.saffronLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
    color: colors.ink,
    marginTop: spacing.md,
  },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
})
