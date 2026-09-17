import Svg, { Circle, Path, Rect } from 'react-native-svg'

/** Decorative campus architecture, not a representation of a real building. */
export function CampusIllustration() {
  return (
    <Svg width="174" height="140" viewBox="0 0 174 140" accessible={false}>
      <Circle cx="112" cy="32" r="31" fill="#E9BA64" />
      <Rect x="57" y="57" width="86" height="82" fill="#F5DFB4" stroke="#D8B782" />
      <Path d="M50 57 L100 28 L150 57 Z" fill="#C57948" />
      <Path d="M69 69H82V133H69Z M94 69H107V133H94Z M119 69H132V133H119Z" fill="#B98555" />
      <Path d="M17 137C14 120 0 56 17 44C37 29 49 99 48 137Z" fill="#72956D" />
      <Path d="M136 138C133 114 143 64 161 62C180 58 172 116 174 138Z" fill="#456C4E" />
      <Rect x="0" y="131" width="174" height="9" fill="#B9C6A7" />
    </Svg>
  )
}
