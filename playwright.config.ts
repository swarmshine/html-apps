import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
    testDir: './tests',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    reporter: 'list',
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ],
})
