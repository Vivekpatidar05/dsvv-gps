/**
 * The little statistics the wayfinding page needs, so that "this junction
 * confuses people" and "the sign helped" are claims the numbers support
 * rather than the luck of a few walks.
 *
 * Pure, and checked by scripts/test-stats.mjs.
 */

/**
 * The standard normal distribution function, Φ(z).
 *
 * From the complementary error function by W. J. Cody's rational
 * approximation as given in Numerical Recipes (erfc, fractional error below
 * 1.2 × 10⁻⁷) — far finer than any decision here depends on.
 */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2
  const t = 1 / (1 + 0.5 * x)
  const erfc =
    t *
    Math.exp(
      -x * x -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    )
  return z >= 0 ? 1 - erfc / 2 : erfc / 2
}

export interface Interval {
  rate: number
  low: number
  high: number
}

/**
 * Wilson's score interval for a proportion — honest with small counts, where
 * the textbook ± 1.96·√(p(1−p)/n) gives nonsense (a 0% rate from three
 * walks does not mean "certainly 0%").
 */
export function wilson(successes: number, trials: number, z = 1.96): Interval {
  if (trials <= 0) return { rate: 0, low: 0, high: 1 }
  const p = successes / trials
  const z2 = z * z
  const denominator = 1 + z2 / trials
  const centre = (p + z2 / (2 * trials)) / denominator
  const half = (z * Math.sqrt((p * (1 - p)) / trials + z2 / (4 * trials * trials))) / denominator
  return { rate: p, low: Math.max(0, centre - half), high: Math.min(1, centre + half) }
}

/**
 * Two-proportion z-test: is the rate x1/n1 different from x2/n2? Returns the
 * two-sided p-value; below 0.05 is the usual line for "not chance".
 */
export function twoProportionTest(
  x1: number,
  n1: number,
  x2: number,
  n2: number,
): { z: number; p: number } {
  if (n1 <= 0 || n2 <= 0) return { z: 0, p: 1 }
  const pooled = (x1 + x2) / (n1 + n2)
  const spread = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2))
  if (spread === 0) return { z: 0, p: 1 }
  const z = (x1 / n1 - x2 / n2) / spread
  return { z, p: 2 * (1 - normalCdf(Math.abs(z))) }
}
