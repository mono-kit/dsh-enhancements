/** Host half: ESM plugin whose default export is the worktree manager Service. */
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
