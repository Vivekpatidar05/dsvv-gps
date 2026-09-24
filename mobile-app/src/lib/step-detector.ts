/**
 * Counts steps from the accelerometer and estimates how long each one is.
 *
 * GPS on a tree-lined campus is good to ten or twenty metres and arrives once
 * a second. A walker's steps are exact in number and arrive twice a second, so
 * between two GPS fixes the steps say how far someone has moved — which is
 * what lets the particle filter (particle-filter.ts) follow a walker through a
 * junction before GPS has noticed they are there.
 *
 * THE SIGNAL. The phone reports acceleration in g, including gravity, along
 * axes that turn with the phone. Its magnitude does not turn: a person walking
 * rises and falls once per step, and the magnitude swings a few m/s² above
 * and below gravity in time with it. So:
 *
 *   1. magnitude, in m/s²;
 *   2. minus a slowly-tracking baseline (gravity, and any drift);
 *   3. smoothed over about 60 ms to take off sensor noise;
 *   4. a step is a peak above +HIGH that follows a trough below −LOW, at
 *      least MIN_INTERVAL_MS after the previous step.
 *
 * Requiring the trough is what stops a single jolt — the phone bumped, a hand
 * gesture — from counting twice, and what keeps a phone lying on a desk from
 * counting at all.
 *
 * STEP LENGTH. Weinberg's estimate: k × (peak − trough)^¼. Longer strides hit
 * the ground harder, and the fourth root turns that into a length that varies
 * with pace the way stride length actually does. k differs from person to
 * person, so it starts at a typical value and is corrected against GPS on
 * stretches where GPS is good (see calibrate()).
 */

/** Standard gravity, in m/s². expo-sensors reports acceleration in g. */
export const GRAVITY = 9.80665

/** Baseline time constant: slow enough to ignore a step, quick enough for a turn of the phone. */
const BASELINE_TAU_S = 1.5
/** Smoothing time constant: removes sensor noise without flattening a step. */
const SMOOTH_TAU_S = 0.06

/** A step's peak must rise at least this far above gravity, in m/s². */
const HIGH = 0.65
/** And be preceded by a trough at least this far below it. */
const LOW = 0.35
/** Nobody walks faster than about 3.8 steps a second. */
const MIN_INTERVAL_MS = 260

/** The usual Weinberg constant for accelerations in m/s² and lengths in metres. */
export const DEFAULT_STEP_K = 0.47
const MIN_K = 0.3
const MAX_K = 0.7

/** Clamp for a single step, so one violent jolt cannot become a 2 m stride. */
const MIN_STEP_METRES = 0.35
const MAX_STEP_METRES = 0.95

export interface StepEvent {
  /** Timestamp of the step, in the same clock as the samples (ms). */
  at: number
  /** Estimated length of the step, in metres. */
  length: number
}

export class StepDetector {
  /** Weinberg constant in use; calibrate() moves it. */
  k: number

  private lastT: number | null = null
  private baseline = GRAVITY
  private smooth = 0
  private previous = 0
  private rising = false
  private trough = Infinity
  private lastStepAt = -Infinity

  constructor(k = DEFAULT_STEP_K) {
    this.k = clamp(k, MIN_K, MAX_K)
  }

  /**
   * Feeds one accelerometer sample, in g, taken at time `t` in milliseconds.
   * Returns a step when this sample completes one, otherwise null.
   */
  push(t: number, x: number, y: number, z: number): StepEvent | null {
    const magnitude = Math.sqrt(x * x + y * y + z * z) * GRAVITY
    if (!Number.isFinite(magnitude)) return null

    if (this.lastT === null) {
      this.lastT = t
      this.baseline = magnitude
      return null
    }

    // Irregular sampling is normal on Android; a long gap (the app paused)
    // is clamped so the filters do not leap.
    const dt = clamp((t - this.lastT) / 1000, 0.001, 0.2)
    this.lastT = t

    this.baseline += (1 - Math.exp(-dt / BASELINE_TAU_S)) * (magnitude - this.baseline)
    const linear = magnitude - this.baseline
    this.smooth += (1 - Math.exp(-dt / SMOOTH_TAU_S)) * (linear - this.smooth)

    const value = this.smooth
    let step: StepEvent | null = null

    if (value < this.trough) this.trough = value

    if (value > this.previous) {
      this.rising = true
    } else if (value < this.previous && this.rising) {
      // The previous sample was a local maximum.
      this.rising = false
      const peak = this.previous
      if (peak >= HIGH && this.trough <= -LOW && t - this.lastStepAt >= MIN_INTERVAL_MS) {
        const swing = peak - this.trough
        step = {
          at: t,
          length: clamp(this.k * Math.pow(swing, 0.25), MIN_STEP_METRES, MAX_STEP_METRES),
        }
        this.lastStepAt = t
        // The next step needs a trough of its own.
        this.trough = Infinity
      }
    }

    this.previous = value
    return step
  }

  /**
   * Corrects the step-length constant from a stretch where GPS is trusted.
   *
   * `ratio` is GPS distance over the distance the steps added up to. Moved a
   * quarter of the way each time and clamped, so one poor comparison cannot
   * wreck an estimate that many good ones built.
   */
  calibrate(ratio: number): void {
    if (!Number.isFinite(ratio) || ratio <= 0) return
    const bounded = clamp(ratio, 0.7, 1.4)
    this.k = clamp(this.k * (1 + 0.25 * (bounded - 1)), MIN_K, MAX_K)
  }

  /** Forget the signal history, e.g. after the sensor was paused. */
  reset(): void {
    this.lastT = null
    this.smooth = 0
    this.previous = 0
    this.rising = false
    this.trough = Infinity
    this.lastStepAt = -Infinity
  }
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}
