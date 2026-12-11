import { defineConfig, devices } from '@playwright/test';

// End-to-end tests with server and client together (ADR-010 D4). They need the build: `npm run build`.
const PORT = 4799;
/** The server on the synthetic graph of Requirement 16, for the performance measure (e2e/performance.spec.ts). */
export const SYNTHETIC = `http://127.0.0.1:4798`;
export const TOKEN = 'token-e2e';
/** The server on a small project with warnings (e2e/warnings), for the warning list (Requirement 14). */
export const WARNINGS = `http://127.0.0.1:4797`;
/**
 * Optional: the server on a copy of another project's documents (`SAFE_DOCS`, as in packages/core/test/safe.test.ts),
 * for the measure of e2e/performance.spec.ts on real documents (Requirement 16).
 */
const SAFE_DOCS = process.env['SAFE_DOCS'];
export const SAFE = SAFE_DOCS ? `http://127.0.0.1:4796` : undefined;

export default defineConfig({
  testDir: 'e2e',
  // The texts the tests look for are in English: the interface follows the browser language (Requirement 18).
  use: { baseURL: `http://127.0.0.1:${PORT}`, locale: 'en-US' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // On a copy of spec/: the tests save frames and positions (ADR-001).
      command: `node e2e/serve-copy.ts spec ${PORT}`,
      url: `http://127.0.0.1:${PORT}/?token=${TOKEN}`,
      env: { VISUALSPEC_TOKEN: TOKEN },
      reuseExistingServer: false,
    },
    {
      command: `node packages/server/dist/visualspec.mjs e2e/warnings --port 4797 --no-open`,
      url: `${WARNINGS}/?token=${TOKEN}`,
      env: { VISUALSPEC_TOKEN: TOKEN },
      reuseExistingServer: false,
    },
    {
      command: 'node e2e/synthetic-server.ts 4798',
      url: `${SYNTHETIC}/?token=${TOKEN}`,
      env: { VISUALSPEC_TOKEN: TOKEN },
      reuseExistingServer: false,
    },
    ...(SAFE_DOCS
      ? [
          {
            command: `node e2e/serve-copy.ts ${JSON.stringify(SAFE_DOCS)} 4796`,
            url: `${SAFE}/?token=${TOKEN}`,
            env: { VISUALSPEC_TOKEN: TOKEN },
            reuseExistingServer: false,
          },
        ]
      : []),
  ],
});
