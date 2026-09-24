/**
 * Runs every scripts/test-*.mjs in turn, each in its own Node process, and
 * fails if any of them fails. Needs Node 23.6 or newer (see ts-hooks.mjs).
 *
 *   npm test
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const folder = fileURLToPath(new URL('.', import.meta.url))
const tests = readdirSync(folder)
  .filter((name) => /^test-.+\.mjs$/.test(name))
  .sort()

const failed = []
for (const name of tests) {
  console.log(`\n=== ${name}`)
  const run = spawnSync(
    process.execPath,
    ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', name],
    { cwd: folder, stdio: 'inherit' },
  )
  if (run.status !== 0) failed.push(name)
}

console.log(
  failed.length === 0
    ? `\nall ${tests.length} test scripts passed`
    : `\n${failed.length} of ${tests.length} test scripts failed: ${failed.join(', ')}`,
)
process.exitCode = failed.length === 0 ? 0 : 1
