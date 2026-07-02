import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  format: 'esm',
  dts: true,
  // Emit .js/.d.ts rather than .mjs/.d.mts; "type": "module" already marks them ESM.
  fixedExtension: false,
})
