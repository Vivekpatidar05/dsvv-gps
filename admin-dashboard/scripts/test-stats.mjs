/**
 * Checks the statistics behind the wayfinding page and the "not walked
 * lately" flag: the normal distribution, Wilson intervals (including that
 * they really cover 95%), the two-proportion test, junction flagging, a
 * sign's before-and-after, and path usage.
 *
 *   node scripts/test-stats.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const { normalCdf, wilson, twoProportionTest } = await import('../src/lib/stats.ts')
const { analyseJunctions, mergeJunctions, signEffect, totalsNear, MIN_PASSES } = await import(
  '../src/lib/wayfinding-analysis.ts'
)
const { pathUsage, MIN_WALKS_TO_JUDGE, STALE_DAYS } = await import('../src/lib/path-usage.ts')
const geo = await import('../src/lib/geo.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance

// The normal distribution.
check(near(normalCdf(0), 0.5, 1e-7), 'Φ(0) = 0.5')
check(near(normalCdf(1.96), 0.9750021, 1e-6), 'Φ(1.96) = 0.975')
check(near(normalCdf(-1), 0.1586553, 1e-6), 'Φ(−1) = 0.1587')
check(near(normalCdf(3), 0.9986501, 1e-6), 'Φ(3) = 0.99865')

// Wilson intervals, against published values.
{
  const none = wilson(0, 10)
  check(none.low === 0 && near(none.high, 0.2775, 5e-4), `0 of 10: 0 to 0.2775 (${none.high.toFixed(4)})`)
  const half = wilson(5, 10)
  check(near(half.low, 0.2366, 5e-4) && near(half.high, 0.7634, 5e-4), 'half of 10: 0.2366 to 0.7634')
  check(wilson(0, 0).low === 0 && wilson(0, 0).high === 1, 'no trials: anything is possible')
}

// …and that they cover the truth about 95% of the time.
{
  let seed = 3
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (const [p, n] of [[0.2, 30], [0.05, 60], [0.5, 12]]) {
    let covered = 0
    const runs = 4000
    for (let run = 0; run < runs; run += 1) {
      let x = 0
      for (let i = 0; i < n; i += 1) if (random() < p) x += 1
      const interval = wilson(x, n)
      if (interval.low <= p && p <= interval.high) covered += 1
    }
    const coverage = covered / runs
    check(coverage > 0.92 && coverage < 0.985, `coverage ${(coverage * 100).toFixed(1)}% for p=${p}, n=${n}`)
  }
}

// Two proportions.
{
  const { z, p } = twoProportionTest(30, 100, 15, 100)
  check(near(z, 2.540, 0.005), `z = 2.54 (${z.toFixed(3)})`)
  check(p > 0.010 && p < 0.012, `p ≈ 0.011 (${p.toFixed(4)})`)
  check(twoProportionTest(10, 100, 10, 100).p > 0.99, 'equal rates: no difference')
  check(twoProportionTest(0, 0, 3, 10).p === 1, 'no data: no claim')
}

// Junctions.
{
  const frame = geo.makeFrame([78.19317, 29.99862])
  const row = (x, y, passes, wrong, top = null) => {
    const [longitude, latitude] = frame.toLngLat({ x, y })
    return { latitude, longitude, passes, wrong, top_destination: top }
  }
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => row(i * 50, 0, 50, 2)),
    row(0, 100, 50, 20, 'library'),
    row(2, 100, 4, 2, 'library'), // two metres away: the same junction
    row(300, 300, 3, 2, 'hostel'), // too few passes to judge
  ]
  const merged = mergeJunctions(rows)
  check(merged.length === 12, `nearby totals merge (${merged.length} junctions)`)
  const report = analyseJunctions(rows)
  const worst = report.junctions[0]
  check(worst.flagged && worst.passes === 54 && worst.wrong === 22, 'the confusing junction is flagged, merged totals')
  check(worst.topDestination === 'library', 'with where the lost were heading')
  check(report.junctions.filter((junction) => junction.flagged).length === 1, 'and only it')
  const small = report.junctions.find((junction) => junction.passes === 3)
  check(small && !small.flagged && MIN_PASSES > 3, 'three walks are not enough to flag a junction')
  check(near(report.campusRate, (20 + 20 + 2 + 2) / (500 + 54 + 3), 1e-12), 'campus rate over all passes')

  const [longitude, latitude] = frame.toLngLat({ x: 1, y: 100 })
  const totals = totalsNear(rows, [longitude, latitude], 8)
  check(totals.passes === 54 && totals.wrong === 22, 'totals near a sign gather the junction')
}

// A sign's effect.
{
  const better = signEffect({ passes: 100, wrong: 40 }, { passes: 100, wrong: 10 })
  check(better.verdict === 'better' && better.p < 0.05, `40% → 10%: better (p ${better.p.toExponential(1)})`)
  check(signEffect({ passes: 100, wrong: 10 }, { passes: 100, wrong: 40 }).verdict === 'worse', 'the other way: worse')
  check(signEffect({ passes: 100, wrong: 20 }, { passes: 100, wrong: 18 }).verdict === 'no-change', '20% → 18%: no clear change')
  check(signEffect({ passes: 100, wrong: 40 }, { passes: 12, wrong: 0 }).verdict === 'too-early', 'twelve walks after: too early')
}

// Paths nobody walks.
{
  const now = new Date('2026-09-24T12:00:00Z')
  const old = '2026-01-01T00:00:00Z'
  const recent = new Date(now.getTime() - 10 * 86_400_000).toISOString()
  const paths = [
    { id: 'busy', created_at: old, is_active: true },
    { id: 'quiet', created_at: old, is_active: true },
    { id: 'new', created_at: recent, is_active: true },
    { id: 'hidden', created_at: old, is_active: false },
  ]
  const stat = (pathId, walks, allWalks) => ({ pathId, walks, lastWalked: walks ? recent : null, allWalks })
  const judged = pathUsage(paths, [stat('busy', 80, 80), stat('quiet', 0, 80), stat('new', 0, 80), stat('hidden', 0, 80)], now)
  check(judged.judged && [...judged.stale].join() === 'quiet', 'an old, active, unwalked path is stale; new and hidden ones are not')
  const early = pathUsage(paths, [stat('busy', 10, 10), stat('quiet', 0, 10)], now)
  check(!early.judged && early.stale.size === 0 && MIN_WALKS_TO_JUDGE > 10, 'too few walks to judge anything')
  check(STALE_DAYS === 60, 'sixty days')
}

console.log(`all ${checks} stats checks passed`)
