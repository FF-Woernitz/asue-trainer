import { defineConfig } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

// Beide Builds werden wirklich im Browser geprüft: Pages über HTTP, lokal über file://
const start = { args: ['--autoplay-policy=no-user-gesture-required'] }
export default defineConfig({
  testDir: 'tests/e2e', timeout: 75_000, fullyParallel: true, workers: 4, reporter: 'list',
  use: { viewport: { width: 1440, height: 900 }, launchOptions: start, actionTimeout: 8000, screenshot: 'only-on-failure' },
  projects: [
    { name: 'pages', use: { baseURL: 'http://localhost:4173/asue-trainer/' } },
    { name: 'lokal', use: { baseURL: pathToFileURL(resolve('dist/lokal/index.html')).href } },
  ],
  webServer: { command: 'node tools/vorschau.mjs', url: 'http://localhost:4173/asue-trainer/', reuseExistingServer: !process.env.CI },
})
