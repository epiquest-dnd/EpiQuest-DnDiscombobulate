import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { e2eDatabaseUrl } from './e2e/env.ts';

const PORT = 4173;
const baseURL = `http://localhost:${PORT}`;
const ci = Boolean(process.env.CI);
const webDist = fileURLToPath(new URL('./apps/web/dist', import.meta.url));

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command:
      'npm run build --workspace @epiquest/web && npm run start --workspace @epiquest/server',
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      DATABASE_URL: e2eDatabaseUrl(),
      WEB_DIST_DIR: webDist,
      SECURE_COOKIES: 'false',
    },
  },
});
