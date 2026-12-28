/** Host half: ESM plugin with a named apply entry mounted through the compat gate. */
import { defineConfig } from 'tsdown'
import { wrappedEntry } from '@monozx/dsh-compat/build'

export default defineConfig({
  entry: [wrappedEntry('src/index.ts', { target: 'host', root: import.meta.dirname })],
  outDir: 'lib',
  format: ['esm'],
  platform: 'node',
  clean: true,
  dts: false,
  sourcemap: false,
  outExtensions: () => ({ js: '.js' }),
  deps: { alwaysBundle: ['@monozx/dsh-compat'] },
})
