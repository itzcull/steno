import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'happy-dom',
    // Scaffold state: no tests exist yet.
    passWithNoTests: true,
  },
})
