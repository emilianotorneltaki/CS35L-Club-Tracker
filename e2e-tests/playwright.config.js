import { defineConfig, devices } from '@playwright/test';
import { CLIENT_PORT, CLIENT_URL, SERVER_PORT, loadTestEnv } from './e2e/support/env.js';

const env = loadTestEnv();

// End-to-end tests: real browser -> React client -> Express server -> TEST Supabase project.
// Run with `npm run test:e2e` from the repo root. See e2e/README.md for setup.
export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/test-results',
  globalSetup: './e2e/global-setup.js',
  globalTeardown: './e2e/global-teardown.js',

  fullyParallel: true, // every test creates its own accounts and clubs
  forbidOnly: Boolean(process.env.CI), // a stray test.only must not slip into CI
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['html', { outputFolder: 'e2e/report', open: 'never' }]],

  use: {
    baseURL: CLIENT_URL,
    trace: 'retain-on-failure', // step-by-step replay of any failing test
    screenshot: 'only-on-failure',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  // Starts both halves of the app pointed at the TEST database. Never reuses a
  // server that is already running, because that one would use server/.env
  // (the shared development database). Stop `npm run dev` before running tests.
  webServer: [
    {
      command: 'npm --prefix ../server run start',
      url: `http://localhost:${SERVER_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(SERVER_PORT),
        SUPABASE_URL: env.SUPABASE_URL,
        SUPABASE_SERVICE_KEY: env.SUPABASE_SERVICE_KEY,
        CLIENT_URL,
      },
    },
    {
      command: `npm --prefix ../client run dev -- --port ${CLIENT_PORT} --strictPort`,
      url: CLIENT_URL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
