import { defineConfig } from '@playwright/test';

/**
 * E2E smoke suite against a RUNNING stack:
 *   Frontend  http://localhost:3000  (npm start)
 *   Backend   http://localhost:8081  (bootRun)
 * Run: npm run test:e2e
 * Overrides: E2E_BASE_URL, E2E_USER, E2E_INITIAL_PASSWORD, E2E_ADMIN_PASSWORD
 * (the suite replaces the initial administrator password with E2E_ADMIN_PASSWORD
 * when the first sign-in forces a change - see e2e/adminLogin.ts)
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    channel: 'chrome', // system Chrome instead of a downloaded Chromium
    headless: true,
    screenshot: 'only-on-failure'
  }
});
