/**
 * Lets Node run the app's TypeScript modules for the test scripts.
 *
 * Node 23.6+ strips TypeScript types on its own, but the app's imports are
 * written for Metro: without file extensions (`./geo`) and through the `@/`
 * alias for src/. This resolve hook maps both to real files, so a test can
 * import src/lib modules exactly as the app does.
 *
 * Import it first, then load the modules under test with a dynamic import():
 * static imports are resolved before any module body runs, so they would be
 * resolved before this hook exists.
 */
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SRC = new URL('../src/', import.meta.url)
const HAS_EXTENSION = /\.[cm]?[jt]sx?$/

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier
    if (target.startsWith('@/')) target = new URL(target.slice(2), SRC).href

    const relative = target.startsWith('.') || target.startsWith('file:')
    if (relative && !HAS_EXTENSION.test(target)) {
      const base = new URL(target, context.parentURL)
      for (const suffix of ['.ts', '.tsx', '/index.ts']) {
        const candidate = new URL(base.href + suffix)
        if (existsSync(fileURLToPath(candidate))) return nextResolve(candidate.href, context)
      }
    }
    return nextResolve(target, context)
  },
})
