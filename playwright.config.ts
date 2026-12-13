import { defineConfig } from '@playwright/test'

export default defineConfig({
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  projects: [
    { name: 'e2e', testDir: './tests/e2e' },
  ],
})