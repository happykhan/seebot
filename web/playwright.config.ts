import { defineConfig, devices } from '@playwright/test'
const root = `http://127.0.0.1:4287${process.env.GITHUB_ACTIONS ? '/seebot/' : '/'}`

export default defineConfig({
  testDir: './tests/layout',
  testMatch: '**/*.layout.ts',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: root,
    browserName: 'chromium',
    colorScheme: 'light',
    locale: 'en-GB',
    timezoneId: 'Europe/London',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } },
    },
    {
      name: 'mobile',
      use: { ...devices['iPhone 13'], colorScheme: 'light' },
    },
  ],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4287 --strictPort',
    url: root,
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
