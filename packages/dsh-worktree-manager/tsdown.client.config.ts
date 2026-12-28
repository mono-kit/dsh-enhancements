/**
 * Client half: bundle the browser plugin into the Harness closure-factory
 * artifact that DSH's module loader installs.
 */
import { defineConfig } from 'tsdown'
import type { TsdownPlugin } from 'tsdown'
import { wrappedEntry } from '@monozx/dsh-compat/build'

const ID = '@monozx/dsh-worktree-manager'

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
  entry: { client: wrappedEntry('src/client/index.tsx', { target: 'client', root: import.meta.dirname }) },
  outDir: 'lib',
  format: ['cjs'],
  platform: 'browser',
  clean: false,
  dts: false,
  sourcemap: false,
  outExtensions: () => ({ js: '.js' }),
  deps: {
    alwaysBundle: ['@monozx/dsh-compat'],
    neverBundle: [/^react(\/|$)/, /^react-dom(\/|$)/],
  },
  plugins: [moduleLoader(ID)],
})
