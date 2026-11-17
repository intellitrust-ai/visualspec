import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Frame, type Page } from '@playwright/test';

// Diagrammi (PLAN-1, tappa 7; Requisiti 13 e 15; ADR-004): disegno nella vista documento, archyne incorporato,
// scrittura di file e blocchi, conflitti. Ogni prova ha la sua cartella e il suo server.
const TOKEN = 'token-diagrammi';
const PORT = 4794;
const URL = `http://127.0.0.1:${PORT}`;

/** Un documento con fine riga \r\n e due blocchi: scrivere un blocco non deve toccare il resto. */
const MODEL =
  '# Modello\r\n\r\nPrima.\r\n\r\n```mermaid\r\nflowchart LR\r\n  a[Inizio] --> b[Fine]\r\n```\r\n\r\nIn mezzo.\r\n\r\n```mermaid\r\nclassDiagram\r\n  class Requisito\r\n```\r\n\r\nDopo.\r\n';

let server: ChildProcess | undefined;
let folder: string;
const file = (path: string) => join(folder, 'spec', path);

test.describe.configure({ mode: 'serial' });

test.beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'visualspec-diagrammi-'));
  mkdirSync(join(folder, 'spec', 'diagrammi'), { recursive: true });
  writeFileSync(file('requirements.md'), '# Requisiti\n\n## Requisito 1 - Accesso\n');
  writeFileSync(file('model.md'), MODEL);
  writeFileSync(file('diagrammi/contesto.mermaid'), 'flowchart TD\n  x[Utente] --> y[Sistema]\n');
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
});
test.afterEach(async () => {
  const s = server;
  server = undefined;
  if (!s || s.exitCode !== null) return;
  await new Promise<void>((ok) => {
    s.once('exit', () => ok());
    s.kill('SIGINT');
  });
});

async function open(page: Page, query: string) {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await page.goto(`${URL}/?${query}`);
}

/** L'iframe di archyne, quando ha caricato il diagramma (`load` → `loaded`). */
async function editor(page: Page): Promise<Frame> {
  const handle = await page.locator('app-diagram-editor iframe').elementHandle();
  const frame = (await handle!.contentFrame())!;
  await frame.waitForLoadState();
  // Le modifiche contano dopo il `loaded` del diagramma e l'attesa in cui archyne può tornare al suo esempio.
  await settled(page);
  return frame;
}

/** archyne ha caricato il diagramma, ed è passata l'attesa in cui può tornare al suo esempio. */
async function settled(page: Page) {
  await expect(page.locator('app-diagram-editor')).toHaveAttribute('data-settled', 'true', {
    timeout: 20000,
  });
}

/**
 * Una modifica dell'utente in archyne: il testo nuovo entra nell'editor (così `getCode` lo restituisce) e archyne
 * lo manda con `change`, come dopo un cambiamento fatto con il mouse o nel pannello del testo.
 */
async function change(page: Page, frame: Frame, code: string, wait = true) {
  if (wait) await settled(page);
  await page.evaluate((c) => {
    const iframe = document.querySelector<HTMLIFrameElement>('app-diagram-editor iframe')!;
    iframe.contentWindow!.postMessage({ type: 'load', code: c }, location.origin);
  }, code);
  await frame.evaluate(
    (c) => parent.postMessage({ type: 'change', code: c }, location.origin),
    code,
  );
}

test('la vista documento disegna i diagrammi al posto del testo Mermaid', async ({ page }) => {
  await open(page, 'doc=spec%2Fmodel.md');
  const blocks = page.locator('.vs-diagram');
  await expect(blocks).toHaveCount(2);
  await expect(blocks.nth(0).locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
  await expect(blocks.nth(1).locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
  await expect(blocks.nth(0).locator('pre')).toBeHidden();
  await expect(blocks.nth(0)).toContainText('Inizio');
});

test('un blocco si modifica in archyne: si scrive solo il blocco, e chiudendo si torna al documento', async ({
  page,
}) => {
  await open(page, 'doc=spec%2Fmodel.md');
  await page.locator('.vs-diagram').nth(1).getByRole('button', { name: 'Modifica' }).click();
  await expect(page).toHaveURL(/diagram=1&edit=1/);
  const frame = await editor(page);
  // archyne riceve il blocco e lo mostra.
  await expect(frame.getByText('Requisito').first()).toBeVisible({ timeout: 20000 });

  await change(page, frame, 'classDiagram\n  class Requisito\n  class Decisione\n');
  await expect(page.getByTestId('diagram-state')).toHaveText('Salvato');
  expect(readFileSync(file('model.md'), 'utf8')).toBe(
    MODEL.replace(
      'classDiagram\r\n  class Requisito\r\n',
      'classDiagram\r\n  class Requisito\r\n  class Decisione\r\n',
    ),
  );

  await page.getByRole('button', { name: 'Chiudi l’editor' }).click();
  await expect(page).not.toHaveURL(/edit=1/);
  await expect(page.locator('.vs-diagram').nth(1)).toContainText('Decisione', { timeout: 15000 });
});

test('archyne che torna al suo diagramma di esempio subito dopo il caricamento non sovrascrive il blocco', async ({
  page,
}) => {
  await open(page, 'doc=spec%2Fmodel.md&diagram=0&edit=1');
  const handle = await page.locator('app-diagram-editor iframe').elementHandle();
  const frame = (await handle!.contentFrame())!;
  await expect(frame.getByText('Inizio').first()).toBeVisible({ timeout: 20000 });
  // Come archyne appena aperto: dopo `loaded` manda il suo esempio, e lo mostra.
  await expect(page.locator('app-diagram-editor')).not.toHaveAttribute('data-settled', 'true');
  const example = 'flowchart TD\n  start(["Start"]) --> done(["Done"])\n';
  await frame.evaluate(
    (c) => parent.postMessage({ type: 'change', code: c }, location.origin),
    example,
  );
  await expect(page.locator('app-diagram-editor')).toHaveAttribute('data-settled', 'true', {
    timeout: 20000,
  });
  await expect(frame.getByText('Inizio').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(readFileSync(file('model.md'), 'utf8')).toBe(MODEL);
});

test('il blocco cambiato sul disco durante la modifica è un conflitto, e si sceglie la versione', async ({
  page,
}) => {
  await open(page, 'doc=spec%2Fmodel.md&diagram=0&edit=1');
  const frame = await editor(page);
  await expect(frame.getByText('Inizio').first()).toBeVisible({ timeout: 20000 });
  // Senza modifiche in sospeso, un cambiamento sul disco si ricarica da solo.
  writeFileSync(file('model.md'), MODEL.replace('b[Fine]', 'b[Arrivo]'));
  await expect(frame.getByText('Arrivo').first()).toBeVisible({ timeout: 10000 });

  // Con una scrittura che parte da un testo vecchio, il server rifiuta: lo si dice all'utente. La modifica parte
  // subito dopo la scrittura sul disco, prima che l'osservatore la segnali.
  await settled(page);
  writeFileSync(file('model.md'), MODEL.replace('b[Fine]', 'b[Altrove]'));
  await change(page, frame, 'flowchart LR\n  a[Inizio] --> c[Mio]\n', false);
  await expect(page.getByTestId('diagram-conflict')).toBeVisible();
  expect(readFileSync(file('model.md'), 'utf8')).toContain('b[Altrove]');

  await page.getByRole('button', { name: 'Tieni la mia versione' }).click();
  await expect(page.getByTestId('diagram-conflict')).toHaveCount(0);
  await expect.poll(() => readFileSync(file('model.md'), 'utf8')).toContain('c[Mio]');
});

test('un file di diagramma si apre dall’elenco, si modifica, e se ne crea uno nuovo', async ({
  page,
}) => {
  await open(page, 'view=requirements');
  await page.getByRole('treeitem', { name: /contesto\.mermaid/ }).click();
  const frame = await editor(page);
  await expect(frame.getByText('Utente').first()).toBeVisible({ timeout: 20000 });
  await change(page, frame, 'flowchart TD\n  x[Utente] --> z[Archivio]\n');
  await expect(page.getByTestId('diagram-state')).toHaveText('Salvato');
  expect(readFileSync(file('diagrammi/contesto.mermaid'), 'utf8')).toBe(
    'flowchart TD\n  x[Utente] --> z[Archivio]\n',
  );

  await page.getByRole('button', { name: '+ Nuovo diagramma' }).click();
  await page.getByRole('textbox', { name: 'Percorso del nuovo diagramma' }).fill('diagrammi/stati');
  await page.getByRole('button', { name: 'Crea' }).click();
  await expect(page).toHaveURL(/doc=spec%2Fdiagrammi%2Fstati\.mermaid/);
  await expect(page.getByRole('treeitem', { name: /stati\.mermaid/ })).toBeVisible();
  expect(readFileSync(file('diagrammi/stati.mermaid'), 'utf8')).toBe('flowchart TD\n');
});
