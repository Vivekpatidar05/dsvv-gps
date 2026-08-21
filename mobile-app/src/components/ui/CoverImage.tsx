import { useEffect, useState } from 'react'
import { StyleSheet } from 'react-native'
import { Image, type ImageStyle } from 'expo-image'

/**
 * A photo that fills its container completely.
 *
 * Positioned absolutely rather than sized `width: '100%', height: '100%'`.
 * expo-image does not resolve a percentage height against its parent on
 * Android — it falls back to the picture's own aspect ratio, so every cover
 * photo was drawn across the top of its box with the remainder left empty.
 * A 328x130 photo in a 250dp banner filled 163dp of it and no more, which is
 * the half-drawn header this replaces. Four insets of zero give the native
 * view a concrete frame, so `contentFit` finally has something to crop
 * against.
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

  // A recycled row points at a different photo; forget the previous failure or
  // the new one is skipped before it has been tried.
  useEffect(() => setFailed(false), [uri])

  const source = failed && fallbackUri ? fallbackUri : uri

  return (
    <Image
      source={{ uri: source }}
      style={[StyleSheet.absoluteFill, style ?? {}]}
      contentFit={contentFit}
      transition={transition}
      recyclingKey={recyclingKey ?? uri}
      onError={() => {
        if (fallbackUri && !failed) setFailed(true)
      }}
    />
  )
}
