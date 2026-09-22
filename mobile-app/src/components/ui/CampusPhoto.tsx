import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Image, type ImageSource } from 'expo-image'
import mahakalPhoto from '../../../assets/images/campus-mahakal.webp'

/**
 * A campus photograph filling its parent.
 *
 * A bundled photograph is the fallback — Mahakal Mandir unless the caller
 * names another — and it is bundled so that the screens which open first
 * still have something behind their headline with no connection. Pass `uri`
 * where a better photograph is already loaded — the same picture appearing
 * as the banner of two different screens makes a small campus look smaller
 * than it is.
 *
 * While `uri` loads, the bundled picture stands in for it rather than an
 * empty box. When the two are the same photograph, as on the home hero, the
 * swap is invisible.
 */
export function CampusPhoto({
  uri,
  fallback = mahakalPhoto,
}: {
  uri?: string | null
  fallback?: ImageSource | number
}) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [failed, setFailed] = useState(false)
  const remote = uri && !failed
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout
        setBox((previous) =>
          previous.width === width && previous.height === height ? previous : { width, height },
        )
      }}
    >
      {box.width > 0 && (
        <Image
          source={remote ? { uri } : fallback}
          placeholder={remote ? fallback : undefined}
          placeholderContentFit="cover"
          style={box}
          contentFit="cover"
          transition={0}
          onError={() => setFailed(true)}
          accessibilityLabel="Dev Sanskriti Vishwavidyalaya campus"
        />
      )}
    </View>
  )
}
