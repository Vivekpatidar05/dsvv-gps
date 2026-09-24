import type { AudioPlayer } from 'expo-audio'
import leftTick from '../../assets/audio/beacon-left.wav'
import rightTick from '../../assets/audio/beacon-right.wav'
import aheadChime from '../../assets/audio/beacon-ahead.wav'

/**
 * The sound beacon: a soft tick in headphones, coming from the direction of
 * the way to walk, and a brighter chime when facing it.
 *
 * expo-audio has no stereo pan, so the tick exists twice — only in the left
 * channel, and only in the right — and both play on a loop with their
 * volumes set by equal-power panning: straight ahead both are at 71%, fully
 * to one side one is at 100% and the other silent. Behind the listener the
 * tick is quieter, because stereo alone cannot tell front from back and the
 * chime only sounds when facing the way.
 *
 * expo-audio is a native module that builds before this one do not have, so
 * it is loaded only when asked for, and an older build simply reports the
 * beacon unavailable instead of crashing — the same approach as the 360°
 * viewer's expo-gl.
 */

type ExpoAudio = typeof import('expo-audio')

let loaded: ExpoAudio | null | undefined

function expoAudio(): ExpoAudio | null {
  if (loaded === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require('expo-audio') as ExpoAudio
    } catch {
      loaded = null
    }
  }
  return loaded
}

/** Whether this build of the app can play the beacon at all. */
export function beaconAvailable(): boolean {
  return expoAudio() !== null
}

/** Within this many degrees of the way, the chime sounds. */
const AHEAD_DEGREES = 15
/** At most one chime this often. */
const CHIME_GAP_MS = 1500
/** How much quieter the tick is when the way is behind. */
const BEHIND_VOLUME = 0.5

export class SoundBeacon {
  private left: AudioPlayer | null = null
  private right: AudioPlayer | null = null
  private ahead: AudioPlayer | null = null
  private lastChime = 0

  /** Starts the ticking, silent until the first update(). Returns false if it cannot play. */
  async start(): Promise<boolean> {
    const audio = expoAudio()
    if (!audio) return false
    try {
      await audio.setAudioModeAsync({
        playsInSilentMode: true,
        // Mixed, so spoken directions and the beacon can be heard together.
        interruptionMode: 'mixWithOthers',
        shouldPlayInBackground: false,
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
      })
      this.left = audio.createAudioPlayer(leftTick)
      this.right = audio.createAudioPlayer(rightTick)
      this.ahead = audio.createAudioPlayer(aheadChime)
      for (const player of [this.left, this.right]) {
        player.loop = true
        player.volume = 0
        player.play()
      }
      return true
    } catch {
      this.stop()
      return false
    }
  }

  /**
   * `relative` is the direction of the way to walk from where the phone
   * points, −180 (left) to 180 (right), or null when there is none.
   */
  update(relative: number | null): void {
    const { left, right, ahead } = this
    if (!left || !right) return
    try {
      if (relative === null || !Number.isFinite(relative)) {
        left.volume = 0
        right.volume = 0
        return
      }
      const pan = Math.sin((relative * Math.PI) / 180)
      const angle = ((pan + 1) * Math.PI) / 4
      const level = Math.abs(relative) > 90 ? BEHIND_VOLUME : 1
      left.volume = Math.cos(angle) * level
      right.volume = Math.sin(angle) * level

      const now = Date.now()
      if (ahead && Math.abs(relative) <= AHEAD_DEGREES && now - this.lastChime >= CHIME_GAP_MS) {
        this.lastChime = now
        ahead.seekTo(0).catch(() => undefined)
        ahead.play()
      }
    } catch {
      // A player torn down mid-update; the next start() makes new ones.
    }
  }

  stop(): void {
    for (const player of [this.left, this.right, this.ahead]) {
      if (!player) continue
      try {
        player.pause()
        player.remove()
      } catch {
        // Already released.
      }
    }
    this.left = null
    this.right = null
    this.ahead = null
  }
}
