import { useEffect, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { Image, type ImageStyle } from 'expo-image'

/**
 * A photo that fills its container completely.
 *
 * The container is measured first and the image is given those dimensions as
 * concrete numbers. Nothing else proved reliable: expo-image on some Android
 * handsets resolves an absolute fill (and any percentage size) against the
 * picture's own aspect ratio instead of the parent, drawing the photo across
 * the top of its box and leaving the rest empty — the half-drawn heroes and
 * banners this replaces. A number is a number on every device, so `contentFit`
 * finally has a frame to crop against everywhere.
 *
 * The one-frame gap before layout lands is invisible: the image fades in
 * through `transition` anyway.
 *
 * The container must have a definite size, which every caller here does.
 */
export function CoverImage({
  uri,
  fallbackUri,
  style,
  contentFit = 'cover',
  transition = 180,
  recyclingKey,
}: {
  uri: string
  /** Used if `uri` fails — list rows ask for a thumbnail that may not exist. */
  fallbackUri?: string
  style?: ImageStyle
  contentFit?: 'cover' | 'contain'
  transition?: number
  recyclingKey?: string
}) {
  const [failed, setFailed] = useState(false)
  const [box, setBox] = useState<{ width: number; height: number } | null>(null)

  // A recycled row points at a different photo; forget the previous failure or
  // the new one is skipped before it has been tried.
  useEffect(() => setFailed(false), [uri])

  const source = failed && fallbackUri ? fallbackUri : uri

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    if (width > 0 && height > 0) {
      setBox((current) =>
        current && current.width === width && current.height === height
          ? current
          : { width, height },
      )
    }
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {box && (
        <Image
          source={{ uri: source }}
          style={[{ width: box.width, height: box.height }, style ?? {}]}
          contentFit={contentFit}
          transition={transition}
          recyclingKey={recyclingKey ?? uri}
          onError={() => {
            if (fallbackUri && !failed) setFailed(true)
          }}
        />
      )}
    </View>
  )
}
