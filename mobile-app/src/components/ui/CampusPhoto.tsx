import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import campusPhoto from '../../../assets/images/campus-mahakal.webp'

/** Bundled campus photograph from the approved reference, available offline. */
export function CampusPhoto() {
  const [box, setBox] = useState({ width: 0, height: 0 })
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
          source={campusPhoto}
          style={box}
          contentFit="cover"
          transition={0}
          accessibilityLabel="Mahakal Mandir, DSVV campus"
        />
      )}
    </View>
  )
}
