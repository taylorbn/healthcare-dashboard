import { defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
      // A fixed, fake API origin: tests never depend on a local .env or a
      // running backend; MSW answers every request.
      env: { VITE_API_URL: 'http://api.test' },
      restoreMocks: true,
    },
  }),
)
