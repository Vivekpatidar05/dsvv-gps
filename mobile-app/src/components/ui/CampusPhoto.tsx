import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import campusPhoto from '../../../assets/images/campus-mahakal.webp'

/**
 * A campus photograph filling its parent.
 *
 * The bundled image of Mahakal Mandir is the fallback, and it is bundled so
 * that the screens which open first still have something behind their
 * headline with no connection. Pass `uri` where a better photograph is already
 * loaded — the same picture appearing as the banner of two different screens
 * makes a small campus look smaller than it is.
 */
export function CampusPhoto({ uri }: { uri?: string | null }) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [failed, setFailed] = useState(false)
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
          source={uri && !failed ? { uri } : campusPhoto}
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
