import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// Il formato del progetto (PLAN-3, tappa 2; Requisito 20.3; ADR-012 D4): un progetto OpenSpec a cui si aggiungono
// requisiti architecture-centric, e un progetto ambiguo. Ogni prova ha la sua cartella e il suo server.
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

test.describe('un progetto OpenSpec', () => {
  test.beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'visualspec-openspec-'));
    write({ 'openspec/specs/auth/spec.md': SPEC, 'spec/note.md': '# Note\n' });
    await start();
  });

  test('si apre senza domande, con il suo formato e la sola cartella openspec/', async ({
    page,
  }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'capabilities');
    await expect(page.getByTestId('active-formats')).toHaveText(/^\s*Formato: OpenSpec\s*$/);
    // La radice dell'elenco è la cartella del formato: spec/ non si vede.
    await expect(entry(page, 'specs')).toBeVisible();
    await expect(entry(page, 'note.md')).toHaveCount(0);
    // Con un solo formato il dettaglio non nomina il formato.
    await node(page, 'cap:auth').click();
    await expect(page.getByTestId('detail')).not.toContainText('OpenSpec');
    expect(existsSync(settingsFile())).toBe(false);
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
    const chooser = page.getByTestId('formats');
    await expect(chooser).toContainText('(in uso)');
    await expect(chooser.getByLabel('OpenSpec')).toBeChecked();
    await page.getByRole('button', { name: 'Annulla' }).click();
    await ready(page, 'capabilities');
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
    await chooser.getByLabel('OpenSpec').check();
    await chooser.getByRole('button', { name: 'Usa questo formato' }).click();
    await ready(page, 'capabilities');
    expect(JSON.parse(readFileSync(settingsFile(), 'utf8'))).toEqual({ format: 'openspec' });

    await stop();
    await start();
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'capabilities');
    await expect(page.getByTestId('formats')).toHaveCount(0);

    // Dal comando dell'intestazione si passa al formato architecture-centric.
    await page.getByTestId('active-formats').click();
    await page.getByTestId('formats').getByLabel('architecture-centric').check();
    await page.getByRole('button', { name: 'Usa questo formato' }).click();
    await ready(page, 'requirements');
    await expect(page.getByTestId('active-formats')).toHaveText(
      /^\s*Formato: architecture-centric\s*$/,
    );
    expect(JSON.parse(readFileSync(settingsFile(), 'utf8'))).toEqual({
      format: 'architecture-centric',
    });
  });

  test('le impostazioni scritte a mano valgono; quelle non valide si segnalano e si sceglie di nuovo', async ({
    page,
  }) => {
    await stop();
    write({ 'spec/visualspec.settings': '{ "format": "openspec" }' });
    await start();
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'capabilities');
    // Modificate a progetto aperto, valgono subito.
    writeFileSync(settingsFile(), '{ "format": "architecture-centric" }');
    await expect(page.getByTestId('active-formats')).toHaveText(
      /^\s*Formato: architecture-centric\s*$/,
    );
    await ready(page, 'requirements');

    // Un formato sconosciuto non vale: il riconoscimento è di nuovo ambiguo, e si chiede di nuovo.
    writeFileSync(settingsFile(), '{ "format": "madr" }');
    await expect(page.getByTestId('formats')).toContainText('Scegli quale usare');
    await page.getByTestId('formats').getByLabel('architecture-centric').check();
    await page.getByRole('button', { name: 'Usa questo formato' }).click();
    await ready(page, 'requirements');

    // La forma con un formato per categoria non vale, e nemmeno un file che non è JSON.
    writeFileSync(settingsFile(), '{ "formats": { "specifications": "architecture-centric" } }');
    await expect(page.getByTestId('formats')).toContainText('Scegli quale usare');
    await page.getByTestId('formats').getByLabel('OpenSpec').check();
    await page.getByRole('button', { name: 'Usa questo formato' }).click();
    await ready(page, 'capabilities');
    writeFileSync(settingsFile(), '{ "format": "openspec" ');
    await expect(page.getByTestId('formats')).toContainText('Scegli quale usare');
  });
});
