/**
 * Writes the sound beacon's audio files to assets/audio/.
 *
 * The beacon is heard in headphones: a soft tick, repeated, coming from the
 * direction of the way to walk. expo-audio has no stereo pan, so the tick is
 * written twice — once only in the left channel, once only in the right —
 * and the app plays both in a loop, setting each one's volume from where the
 * destination lies (equal-power panning). A brighter chime, in both ears,
 * marks facing the right way.
 *
 * Generated rather than downloaded so every sound in the app is accounted
 * for: a decaying sine burst is all a tick needs.
 *
 *   node scripts/make-beacon-sounds.mjs
 */
import { Buffer } from 'node:buffer'
import { mkdirSync, writeFileSync } from 'node:fs'

const RATE = 22_050
const OUT = new URL('../assets/audio/', import.meta.url)
mkdirSync(OUT, { recursive: true })

/** A 16-bit stereo PCM WAV from two channels of samples in −1..1. */
function wav(left, right) {
  const frames = left.length
  const data = Buffer.alloc(frames * 4)
  for (let index = 0; index < frames; index += 1) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[index])) * 32767), index * 4)
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[index])) * 32767), index * 4 + 2)
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(2, 22) // stereo
  header.writeUInt32LE(RATE, 24)
  header.writeUInt32LE(RATE * 4, 28)
  header.writeUInt16LE(4, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

/** A tick: a short sine burst that dies away, then silence to fill `seconds`. */
function tick(seconds, frequency, decayMs, loudness) {
  const samples = new Float64Array(Math.round(seconds * RATE))
  const burst = Math.round((decayMs * 5 * RATE) / 1000)
  for (let index = 0; index < Math.min(burst, samples.length); index += 1) {
    const t = index / RATE
    const attack = Math.min(1, index / (0.002 * RATE))
    samples[index] =
      loudness * attack * Math.exp(-t / (decayMs / 1000)) *
      (Math.sin(2 * Math.PI * frequency * t) + 0.3 * Math.sin(2 * Math.PI * 2 * frequency * t))
  }
  return samples
}

const silence = (length) => new Float64Array(length)

// One tick every 0.6 s: fast enough to follow, slow enough not to nag.
const beat = tick(0.6, 880, 18, 0.55)
writeFileSync(new URL('beacon-left.wav', OUT), wav(beat, silence(beat.length)))
writeFileSync(new URL('beacon-right.wav', OUT), wav(silence(beat.length), beat))

// The "facing the right way" chime: two bright partials, in both ears.
const chime = tick(0.35, 1760, 60, 0.4)
const partial = tick(0.35, 2640, 45, 0.2)
const both = chime.map((value, index) => value + partial[index])
writeFileSync(new URL('beacon-ahead.wav', OUT), wav(both, both))

console.log('wrote beacon-left.wav, beacon-right.wav, beacon-ahead.wav')
