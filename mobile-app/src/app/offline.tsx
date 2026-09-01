import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Stack } from 'expo-router'
import { CircleCheck, Download, HardDrive, Map, Trash2, TriangleAlert } from 'lucide-react-native'
import { usePlaces } from '@/hooks/usePlaces'
import { cacheSummary, clearCache } from '@/lib/cache'
import {
  campusBounds,
  deleteCampusPacks,
  downloadCampusPacks,
  hasCampusPacks,
} from '@/lib/offlineMap'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'

type MapState =
  | { status: 'checking' }
  | { status: 'absent' }
  | { status: 'downloading'; percentage: number }
  | { status: 'ready' }
  | { status: 'failed'; message: string }

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export default function OfflineScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const { places } = usePlaces()
  const [mapState, setMapState] = useState<MapState>({ status: 'checking' })
  const [summary, setSummary] = useState<{ entries: number; bytes: number } | null>(null)

  const refreshSummary = useCallback(() => {
    cacheSummary().then(setSummary).catch(() => undefined)
  }, [])

  useEffect(() => {
    hasCampusPacks().then((ready) =>
      setMapState(ready ? { status: 'ready' } : { status: 'absent' }),
    )
    refreshSummary()
  }, [refreshSummary])

  const bounds = campusBounds(places)

  async function handleDownload() {
    if (!bounds) return
    setMapState({ status: 'downloading', percentage: 0 })

    try {
      await downloadCampusPacks(bounds, ({ percentage, completed }) =>
        setMapState(completed ? { status: 'ready' } : { status: 'downloading', percentage }),
      )
    } catch (caught) {
      setMapState({
        status: 'failed',
        message: caught instanceof Error ? caught.message : tr('downloadFailed'),
      })
    }
  }

  async function handleDeleteMap() {
    await deleteCampusPacks()
    setMapState({ status: 'absent' })
  }

  async function handleClearCache() {
    await clearCache()
    refreshSummary()
  }

  return (
    <>
      <Stack.Screen options={{ title: tr('offlineUse') }} />

      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.lede}>{tr('offlineLede')}</Text>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.icon}>
              <Map size={20} color={t.colors.brand} />
            </View>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{tr('campusMapCard')}</Text>
              <Text style={styles.cardBody}>
                {mapState.status === 'ready' ? tr('mapDownloaded') : tr('mapDownloadHint')}
              </Text>
            </View>
          </View>

          {mapState.status === 'checking' && (
            <ActivityIndicator style={styles.spinner} color={t.colors.brand} />
          )}

          {mapState.status === 'downloading' && (
            <View style={styles.progressWrap}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressBar, { width: `${mapState.percentage}%` }]} />
              </View>
              <Text style={styles.progressText}>
                {tr('downloadingPct', { pct: Math.round(mapState.percentage) })}
              </Text>
            </View>
          )}

          {mapState.status === 'failed' && (
            <View style={styles.failed}>
              <TriangleAlert size={15} color={t.colors.danger} />
              <Text style={styles.failedText}>{mapState.message}</Text>
            </View>
          )}

          {mapState.status === 'ready' ? (
            <View style={styles.readyRow}>
              <View style={styles.readyBadge}>
                <CircleCheck size={15} color={t.colors.success} />
                <Text style={styles.readyText}>{tr('savedOnPhone')}</Text>
              </View>
              <Pressable onPress={handleDeleteMap} style={styles.linkButton}>
                <Trash2 size={14} color={t.colors.danger} />
                <Text style={styles.linkText}>{tr('remove')}</Text>
              </Pressable>
            </View>
          ) : mapState.status !== 'downloading' && mapState.status !== 'checking' ? (
            <Pressable
              style={[styles.button, !bounds && styles.buttonDisabled]}
              onPress={handleDownload}
              disabled={!bounds}
            >
              <Download size={16} color={t.colors.onBrand} />
              <Text style={styles.buttonText}>
                {bounds ? tr('downloadCampusMap') : tr('noPlacesToCover')}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.icon}>
              <HardDrive size={20} color={t.colors.brand} />
            </View>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{tr('savedInfo')}</Text>
              <Text style={styles.cardBody}>
                {summary && summary.entries > 0
                  ? tr('savedItems', { n: summary.entries, size: formatBytes(summary.bytes) })
                  : tr('nothingSavedYet')}
              </Text>
            </View>
          </View>

          {summary && summary.entries > 0 && (
            <Pressable onPress={handleClearCache} style={styles.linkButtonWide}>
              <Trash2 size={14} color={t.colors.danger} />
              <Text style={styles.linkText}>{tr('clearSaved')}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  lede: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: t.colors.textMuted,
  },
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
    ...t.shadow.soft,
  },
  cardHead: { flexDirection: 'row', gap: spacing.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: t.colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1 },
  cardTitle: { fontFamily: fonts.heading, fontSize: 16, color: t.colors.text },
  cardBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: t.colors.textMuted,
    marginTop: 2,
  },
  spinner: { marginTop: spacing.lg },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: t.colors.brandDeep,
    marginTop: spacing.lg,
  },
  buttonDisabled: { backgroundColor: t.colors.textMuted },
  buttonText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: t.colors.onBrand },
  progressWrap: { marginTop: spacing.lg },
  progressTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: t.colors.border,
    overflow: 'hidden',
  },
  progressBar: { height: 8, backgroundColor: t.colors.accent },
  progressText: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: t.colors.textMuted,
    marginTop: spacing.sm,
  },
  readyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  readyBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  readyText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: t.colors.success },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkButtonWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
  },
  linkText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: t.colors.danger },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  failedText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: t.colors.danger },
})
