import { defineConfig, devices } from '@playwright/test';

// Prove end-to-end con server e client insieme (ADR-010 D4). Richiedono la build: `npm run build`.
const PORT = 4799;
export const TOKEN = 'token-e2e';

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `node packages/server/dist/visualspec.mjs spec --port ${PORT} --no-open`,
    url: `http://127.0.0.1:${PORT}/?token=${TOKEN}`,
    env: { VISUALSPEC_TOKEN: TOKEN },
    reuseExistingServer: false,
  },
});
