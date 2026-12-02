import { defineConfig, devices } from '@playwright/test';

/**
 * E2E runs against its own API (port 3100) with a frozen clock and a fresh database file, so
 * every run sees identical seeded data. The web dev server (port 4300) proxies /api to it.
 */
const FIXED_NOW = '2026-12-02T15:00:00Z';

export default defineConfig({
  testDir: './e2e',
  // Screenshot capture is opt-in: `npm run screenshots`.
  grepInvert: process.argv.some((a) => a.includes('@screens')) ? undefined : /@screens/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4300',
    trace: 'retain-on-failure',
    timezoneId: 'America/Chicago',
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command:
        "node -e \"for (const s of ['','-wal','-shm']) require('fs').rmSync('apps/api/data/e2e.db'+s,{force:true})\" && npm start -w api",
      url: 'http://127.0.0.1:3100/api/health',
      env: { PORT: '3100', DB_FILE: 'data/e2e.db', FIXED_NOW, CORS_ORIGIN: 'http://localhost:4300' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npx -w web ng serve --port 4300 --proxy-config proxy.e2e.json',
      url: 'http://localhost:4300',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
