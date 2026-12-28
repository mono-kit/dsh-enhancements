/** Host half: a no-op DSH plugin module; all behavior lives in the Client half. */
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  outDir: 'lib',
  format: ['esm'],
  platform: 'node',
  clean: true,
  dts: false,
  sourcemap: false,
  outExtensions: () => ({ js: '.js' }),
})
