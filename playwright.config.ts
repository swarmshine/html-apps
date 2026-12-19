import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
    testDir: './tests',
    globalSetup: './tests/support/global-setup.ts',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    reporter: 'list',
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ],
})
