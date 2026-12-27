/**
 * Client half: bundle the browser plugin into the Harness closure-factory artifact.
 *
 * The Web runtime loads `lib/client.js`, a script that registers a lazy factory
 * with `window.__ModuleLoader__.load({ id, factory, meta })`; `factory(require)`
 * resolves every external from the browser module table. The hub uses inline
 * styles only, so it has no stylesheet registration to carry across versions.
 */
import { defineConfig } from 'tsdown'
import type { TsdownPlugin } from 'tsdown'
import { wrappedEntry } from '@monozx/dsh-compat/build'

const ID = '@monozx/dsh-enhancements-updater'
const ENTRY = wrappedEntry('src/client/index.ts', { target: 'client', root: import.meta.dirname })

/** Wrap the CommonJS chunk in DSH's browser module-loader handoff. */
function moduleLoader(id: string): TsdownPlugin {
  return {
    name: 'dsh-module-loader',
    renderChunk(code: string) {
      return {
        code: `window.__ModuleLoader__.load({ id: ${JSON.stringify(id)}, factory: (require) => {`
          + ` var module = { exports: {} }; var exports = module.exports;\n${code}\nreturn module.exports; } });\n`,
        map: null,
      }
    },
  }
}

export default defineConfig({
  entry: { client: ENTRY },
  outDir: 'lib',
  format: ['cjs'],
  platform: 'browser',
  clean: false,
  dts: false,
  sourcemap: false,
  outExtensions: () => ({ js: '.js' }),
  deps: { alwaysBundle: ['@monozx/dsh-compat'], neverBundle: [/^react(\/|$)/, /^react-dom(\/|$)/] },
  plugins: [moduleLoader(ID)],
})
