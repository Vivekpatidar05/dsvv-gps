/**
 * Launcher assets from the university's own emblem.
 *
 * Source: assets/images/dsvv-logo.png — the official DSVV logo PNG from the
 * university website. The canvas is a wide lockup with the emblem at the left
 * and the university's name in white to the right; the white text is invisible
 * on the transparent canvas but present in the alpha channel, so a plain trim
 * keeps it and the emblem comes out tiny. The crop below finds the emblem by
 * looking for pixels that are both visible and not white.
 *
 * Layout rules:
 * - icon.png: emblem centred on white — how a university mark is normally set.
 * - adaptive foreground: emblem scaled so its corners stay inside the ~66%
 *   safe circle that Android masks to.
 * - monochrome: the emblem's silhouette in white, for Android 13 themed icons.
 *
 * Run: node scripts/make-logo-icons.mjs
 */
import sharp from 'sharp'

const SRC = 'assets/images/dsvv-logo.png'
const OUT = 'assets/images'
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 }
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 }

/** Bounding box of visible, non-white pixels — the emblem, not the wordmark. */
async function emblemCrop() {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  let minX = width
  let minY = height
  let maxX = 0
  let maxY = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const visible = data[i + 3] > 16
      const white = data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240
      if (visible && !white) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const pad = 4
  const left = Math.max(0, minX - pad)
  const top = Math.max(0, minY - pad)
  return sharp(SRC)
    .extract({
      left,
      top,
      width: Math.min(width, maxX + pad) - left,
      height: Math.min(height, maxY + pad) - top,
    })
    .png()
    .toBuffer()
}

/** The emblem resized to a target width, as a buffer plus its final height. */
async function sized(emblem, width) {
  const buffer = await sharp(emblem).resize({ width }).png().toBuffer()
  const meta = await sharp(buffer).metadata()
  return { buffer, width: meta.width, height: meta.height }
}

/** A square canvas with the emblem centred on it. */
async function compose(emblem, canvas, emblemWidth, background, file) {
  const mark = await sized(emblem, emblemWidth)
  await sharp({ create: { width: canvas, height: canvas, channels: 4, background } })
    .composite([
      {
        input: mark.buffer,
        left: Math.round((canvas - mark.width) / 2),
        top: Math.round((canvas - mark.height) / 2),
      },
    ])
    .png()
    .toFile(`${OUT}/${file}`)
  console.log(`wrote ${file}`)
}

const emblem = await emblemCrop()

// The launcher icon and the web favicon: emblem on white.
await compose(emblem, 1024, 660, WHITE, 'icon.png')
await compose(emblem, 48, 40, WHITE, 'favicon.png')

// Adaptive icon. The foreground's corners must stay inside the safe circle
// (about 66% of the canvas), or round masks clip the book's wingtips.
await compose(emblem, 1024, 520, CLEAR, 'android-icon-foreground.png')
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: WHITE } })
  .png()
  .toFile(`${OUT}/android-icon-background.png`)
console.log('wrote android-icon-background.png')

// Themed-icon silhouette: the emblem's alpha filled with solid white.
{
  const mark = await sized(emblem, 520)
  const silhouette = await sharp(mark.buffer)
    .composite([
      {
        input: {
          create: { width: mark.width, height: mark.height, channels: 4, background: WHITE },
        },
        blend: 'in',
      },
    ])
    .png()
    .toBuffer()
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: CLEAR } })
    .composite([
      {
        input: silhouette,
        left: Math.round((1024 - mark.width) / 2),
        top: Math.round((1024 - mark.height) / 2),
      },
    ])
    .png()
    .toFile(`${OUT}/android-icon-monochrome.png`)
  console.log('wrote android-icon-monochrome.png')
}

// Splash: the emblem alone on transparency; the splash screen paints the
// ground colour itself (white, set in app.json).
{
  const mark = await sized(emblem, 512)
  await sharp(mark.buffer).png().toFile(`${OUT}/splash-icon.png`)
  console.log('wrote splash-icon.png')
}

// The in-app mark: the emblem alone on transparency, drawn beside the
// university's name at the top of the campus screens. 168px is three times
// the largest size it is shown at, so it stays sharp on a 3x screen.
{
  const mark = await sized(emblem, 168)
  await sharp(mark.buffer).png().toFile(`${OUT}/dsvv-emblem.png`)
  console.log('wrote dsvv-emblem.png')
}

// The dashboard's copies. Same crop, so the two applications carry one mark:
// the sidebar and login lockup, and the browser tab's favicon.
{
  const DASHBOARD = '../admin-dashboard/public'
  const mark = await sized(emblem, 168)
  await sharp(mark.buffer).png().toFile(`${DASHBOARD}/dsvv-emblem.png`)
  const tab = await sized(emblem, 60)
  await sharp({ create: { width: 64, height: 64, channels: 4, background: CLEAR } })
    .composite([
      {
        input: tab.buffer,
        left: Math.round((64 - tab.width) / 2),
        top: Math.round((64 - tab.height) / 2),
      },
    ])
    .png()
    .toFile(`${DASHBOARD}/favicon.png`)
  console.log('wrote dashboard dsvv-emblem.png and favicon.png')
}
