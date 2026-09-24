import { memo, useMemo } from 'react'
import Svg, { Path, Rect } from 'react-native-svg'
import createQr from 'qrcode-generator'

/**
 * A QR code drawn with react-native-svg.
 *
 * Always dark modules on white, whatever the app's theme: a scanner needs the
 * contrast, and an inverted code in dark mode is one many scanners refuse.
 * The four-module quiet zone the standard asks for is part of the drawing.
 * The modules are one path rather than hundreds of rectangles, so a code of
 * a few hundred modules costs one native view.
 */
export const QrCode = memo(function QrCode({
  value,
  size,
  accessibilityLabel,
}: {
  value: string
  size: number
  accessibilityLabel: string
}) {
  const drawing = useMemo(() => {
    const qr = createQr(0, 'M')
    qr.addData(value)
    qr.make()
    const count = qr.getModuleCount()
    const quiet = 4
    let path = ''
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        if (qr.isDark(row, column)) path += `M${column + quiet} ${row + quiet}h1v1h-1z`
      }
    }
    return { path, total: count + quiet * 2 }
  }, [value])

  // A whole number of points per module keeps module edges crisp; a scaled
  // fraction leaves faint seams between neighbours that some scanners mind.
  const drawn = Math.max(1, Math.floor(size / drawing.total)) * drawing.total

  return (
    <Svg
      width={drawn}
      height={drawn}
      viewBox={`0 0 ${drawing.total} ${drawing.total}`}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Rect width={drawing.total} height={drawing.total} fill="#FFFFFF" />
      <Path d={drawing.path} fill="#1B1D18" />
    </Svg>
  )
})
