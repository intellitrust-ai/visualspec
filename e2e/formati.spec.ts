import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// La composizione dei formati (PLAN-2, tappa 4; Requisito 20; ADR-012 D3–D5): un progetto con OpenSpec per le
// specifiche e ADR architecture-centric, e un progetto ambiguo. Ogni prova ha la sua copia e il suo server.
const TOKEN = 'token-formati';
const PORT = 4793;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
const settingsFile = () => join(folder, 'spec', 'visualspec.settings');

async function start(): Promise<void> {
  server = spawn(
    process.execPath,
    ['packages/server/dist/visualspec.mjs', folder, '--port', String(PORT), '--no-open'],
    { env: { ...process.env, VISUALSPEC_TOKEN: TOKEN }, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  await new Promise<void>((ok, fail) => {
    server!.stdout!.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('VisualSpec')) ok();
    });
    server!.once('exit', (code) => fail(new Error(`Il server è uscito: ${code}`)));
  });
}

async function stop(): Promise<void> {
  const s = server;
  server = undefined;
  if (!s || s.exitCode !== null) return;
  await new Promise<void>((ok) => {
    s.once('exit', () => ok());
    s.kill('SIGINT');
  });
}

/** Una cartella temporanea con i file indicati. */
function write(files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    const target = join(folder, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}

test.describe.configure({ mode: 'serial' });
test.afterEach(stop);

const graph = (page: Page) => page.getByTestId('graph');
const node = (page: Page, id: string) => page.locator(`[data-testid=graph] [model-id="${id}"]`);
const tree = (page: Page) => page.getByRole('tree');
const entry = (page: Page, name: string) =>
  page.getByRole('treeitem', { name, exact: true }).locator('.entry').first();

async function ready(page: Page, view: string) {
  await expect(graph(page)).toHaveAttribute('data-view', view);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
}

const ADR = '# ADR 001 - Sessioni\n\n- **Stato:** accettato\n\n## Decisioni\n\n### D1 - Cookie\n';
const REQ = '# Requisito 1 - Accesso\n- **Priorità:** alta\n';
const SPEC = '# Auth\n\n## Requirements\n\n### Requirement: User login\nThe system SHALL.\n';

test.describe('un progetto con OpenSpec e ADR architecture-centric', () => {
  test.beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'visualspec-misto-'));
    cpSync('packages/core/test/formats/mixed', folder, { recursive: true });
    await start();
  });

  test('si apre senza domande, con le raccolte e le cartelle dei due formati', async ({ page }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    // La vista iniziale è la prima raccolta con requisiti: le capability di OpenSpec.
    await ready(page, 'capabilities');
    await expect(page.getByTestId('active-formats')).toHaveText(
      /Formato: OpenSpec \+ architecture-centric/,
    );
    for (const name of ["Vista d'insieme", 'Capability', 'Change', 'Decisioni'])
      await expect(entry(page, name)).toBeVisible();
    // Una radice per cartella: spec/ e openspec/.
    await expect(entry(page, 'spec')).toBeVisible();
    await expect(entry(page, 'openspec')).toBeVisible();
    // Con più formati il nodo mostra il tipo del formato.
    await expect(node(page, 'cap:auth#user-login')).toContainText('Requisito');
    expect(existsSync(settingsFile())).toBe(false);
  });

  test('un ADR collega i requisiti di OpenSpec, e il dettaglio indica il formato', async ({
    page,
  }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    await page.goto(`${URL}/?view=ADR-001`);
    await ready(page, 'ADR-001');
    await expect(node(page, 'cap:auth#user-login')).toBeAttached();
    await expect(node(page, 'cap:auth#session-expiry')).toBeAttached();
    await node(page, 'ADR-001').click();
    await expect(page.getByTestId('detail')).toContainText('ADR · architecture-centric');
    // Il nodo esterno apre la vista della capability, dove l'ADR è a sua volta esterno.
    await node(page, 'cap:auth#user-login').click();
    await ready(page, 'cap:auth');
    await expect(node(page, 'ADR-001')).toBeAttached();
  });

  test("un formato che compare a progetto aperto si segnala, e l'avviso porta alla scelta", async ({
    page,
  }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'capabilities');
    write({ 'spec/requirements/REQ-1-accesso.md': REQ });
    const warnings = page.getByRole('button', { name: /avvis/ });
    await warnings.click();
    const warning = page
      .getByTestId('warnings')
      .getByRole('button', { name: /resta in uso OpenSpec/ });
    await expect(warning).toContainText('riconosciuti da architecture-centric, OpenSpec');
    await warning.click();
    await expect(page.getByTestId('formats')).toContainText('(in uso)');
    await page.getByRole('button', { name: 'Annulla' }).click();
    await ready(page, 'capabilities');
  });

  test('la vista documento porta da un formato all’altro', async ({ page }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    await page.goto(`${URL}/?doc=spec/note.md`);
    const doc = page.getByTestId('document');
    await expect(doc.locator('a[data-ref="cap:auth#user-login"]')).toBeVisible();
    await expect(doc.locator('a[data-ref="ADR-001"]')).toBeVisible();
  });
});

test.describe('un progetto ambiguo', () => {
  test.beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'visualspec-ambiguo-'));
    write({
      'openspec/specs/auth/spec.md': SPEC,
      'spec/requirements/REQ-1-accesso.md': REQ,
      'spec/decisions/ADR-001-sessioni.md': ADR,
    });
    await start();
  });

  test('chiede il formato, salva la scelta e alla riapertura non chiede più', async ({ page }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    const chooser = page.getByTestId('formats');
    await expect(chooser).toContainText('Scegli quale usare');
    await expect(tree(page)).toHaveCount(0);
    expect(existsSync(settingsFile())).toBe(false);
    await chooser.getByLabel('OpenSpec + architecture-centric').check();
    await chooser.getByRole('button', { name: 'Usa questo formato' }).click();
    await ready(page, 'capabilities');
    expect(JSON.parse(readFileSync(settingsFile(), 'utf8'))).toEqual({
      formats: { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' },
    });

    await stop();
    await start();
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'capabilities');
    await expect(page.getByTestId('formats')).toHaveCount(0);

    // Dal comando dell'intestazione si torna al formato architecture-centric.
    await page.getByTestId('active-formats').click();
    await page.getByTestId('formats').getByLabel('architecture-centric', { exact: true }).check();
    await page.getByRole('button', { name: 'Usa questo formato' }).click();
    await ready(page, 'requirements');
    await expect(page.getByTestId('active-formats')).toHaveText(
      /^\s*Formato: architecture-centric\s*$/,
    );
    expect(JSON.parse(readFileSync(settingsFile(), 'utf8')).formats.specifications).toBe(
      'architecture-centric',
    );
  });

  test('le impostazioni scritte a mano valgono; quelle non valide si segnalano e si sceglie di nuovo', async ({
    page,
  }) => {
    await stop();
    write({ 'spec/visualspec.settings': '{ "formats": { "specifications": "openspec" } }' });
    await start();
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'capabilities');
    // Modificate a progetto aperto, valgono subito: il formato salvato non è più adatto.
    writeFileSync(settingsFile(), '{ "formats": { "architecture-decisions": "openspec" } }');
    await expect(page.getByTestId('formats')).toContainText('Scegli quale usare');
    await page.getByTestId('formats').getByLabel('architecture-centric', { exact: true }).check();
    await page.getByRole('button', { name: 'Usa questo formato' }).click();
    await ready(page, 'requirements');

    // Un file che non è JSON non indica niente: il riconoscimento è di nuovo ambiguo, e si chiede di nuovo.
    writeFileSync(settingsFile(), '{ "formats": { "specifications": "architecture-centric" } ');
    await expect(page.getByTestId('formats')).toContainText('Scegli quale usare');
  });
});
