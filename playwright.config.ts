import { defineConfig, devices } from '@playwright/test';

// Prove end-to-end con server e client insieme (ADR-010 D4). Richiedono la build: `npm run build`.
const PORT = 4799;
/** Il server sul grafo sintetico del Requisito 16, per la misura delle prestazioni (e2e/prestazioni.spec.ts). */
export const SYNTHETIC = `http://127.0.0.1:4798`;
export const TOKEN = 'token-e2e';
/** Il server su un piccolo progetto con avvisi (e2e/avvisi), per l'elenco degli avvisi (Requisito 14). */
export const WARNINGS = `http://127.0.0.1:4797`;
/**
 * Facoltativo: il server su una copia dei documenti di un altro progetto (`SAFE_DOCS`, come in
 * packages/core/test/safe.test.ts), per la misura di e2e/prestazioni.spec.ts su documenti reali (Requisito 16).
 */
const SAFE_DOCS = process.env['SAFE_DOCS'];
export const SAFE = SAFE_DOCS ? `http://127.0.0.1:4796` : undefined;

export default defineConfig({
  testDir: 'e2e',
  // I testi cercati dalle prove sono in italiano: l'interfaccia segue la lingua del browser (Requisito 18).
  use: { baseURL: `http://127.0.0.1:${PORT}`, locale: 'it-IT' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Su una copia di spec/: le prove salvano inquadrature e posizioni (ADR-001).
      command: `node e2e/serve-copy.ts spec ${PORT}`,
      url: `http://127.0.0.1:${PORT}/?token=${TOKEN}`,
      env: { VISUALSPEC_TOKEN: TOKEN },
      reuseExistingServer: false,
    },
    {
      command: `node packages/server/dist/visualspec.mjs e2e/avvisi --port 4797 --no-open`,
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
