import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// Aggiornamento automatico (PLAN-1, tappa 7; Requisito 13; ADR-008): i documenti cambiano sul disco mentre
// l'applicazione è aperta, e più schede restano allineate. Ogni prova ha la sua copia di e2e/layout e il suo server.
const TOKEN = 'token-aggiornamento';
const PORT = 4795;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
const requirements = () => join(folder, 'spec', 'requirements.md');

test.describe.configure({ mode: 'serial' });

test.beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'visualspec-aggiornamento-'));
  cpSync('e2e/layout', folder, { recursive: true });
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

const graph = (page: Page) => page.getByTestId('graph');
const node = (page: Page, id: string) => page.locator(`[data-testid=graph] [model-id="${id}"]`);

async function open(page: Page, query = 'view=doc:requirements.md') {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await page.goto(`${URL}/?${query}`);
  if (query.startsWith('view=')) await expect(graph(page)).toHaveAttribute('data-ready', 'true');
}

async function position(page: Page, id: string): Promise<{ x: number; y: number }> {
  const t = (await node(page, id).getAttribute('transform')) ?? '';
  const m = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(t);
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
}

test('un requisito aggiunto con un editor compare da solo, con la stessa selezione', async ({
  page,
}) => {
  await open(page);
  await node(page, 'Req-2').click();
  await expect(page.getByTestId('detail')).toContainText('Req-2');
  await expect(node(page, 'Req-3')).toHaveCount(0);

  writeFileSync(
    requirements(),
    readFileSync(requirements(), 'utf8') + '\n## Requisito 3 - Nuovo\n',
  );
  await expect(node(page, 'Req-3')).toHaveCount(1);
  // La vista e l'elemento selezionato restano (Requisito 13).
  await expect(graph(page)).toHaveAttribute('data-view', 'doc:requirements.md');
  await expect(page.getByTestId('detail')).toContainText('Req-2');
  expect(page.url()).toContain('view=doc%3Arequirements.md');
});

test('un nodo spostato in una scheda si sposta anche nell’altra', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'it-IT' });
  const [a, b] = [await context.newPage(), await context.newPage()];
  await open(a);
  await open(b);
  const before = await position(b, 'Req-2');

  const box = (await node(a, 'Req-2').boundingBox())!;
  await a.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await a.mouse.down();
  await a.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 40, { steps: 5 });
  await a.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 + 80, { steps: 5 });
  await a.mouse.up();
  const moved = await position(a, 'Req-2');
  expect(moved.x).not.toBe(before.x);

  await expect
    .poll(async () => {
      const p = await position(b, 'Req-2');
      return Math.abs(p.x - moved.x) <= 1 && Math.abs(p.y - moved.y) <= 1;
    })
    .toBe(true);
  await expect(graph(b)).toHaveAttribute('data-fixed', 'true');
  await context.close();
});

test("chi usa l'elenco dei file da tastiera resta sulla sua voce, senza che l'elenco scorra", async ({
  page,
}) => {
  const note = (n: number) => join(folder, 'spec', 'note', `nota-${n}.md`);
  mkdirSync(join(folder, 'spec', 'note'));
  for (let n = 10; n < 60; n++) writeFileSync(note(n), '# Nota\n');
  await open(page);
  const list = page.locator('app-file-list');
  const item = (n: number) =>
    list.locator(`[role=treeitem]:has(> div > [data-key="file:spec/note/nota-${n}.md"])`);
  await expect(item(59)).toBeAttached();
  await item(30).focus();
  // La voce con il focus resta in vista, ma non dove il browser la porterebbe da sola.
  await list.evaluate((e) => (e.scrollTop += 60));
  const before = await list.evaluate((e) => e.scrollTop);
  expect(before).toBeGreaterThan(0);

  writeFileSync(note(50), '# Titolo nuovo\n');
  await expect(item(50)).toContainText('Titolo nuovo');
  await expect(item(30)).toBeFocused();
  expect(await list.evaluate((e) => e.scrollTop)).toBe(before);
  await page.keyboard.press('ArrowDown');
  await expect(item(31)).toBeFocused();

  // Nemmeno di lato.
  await list.evaluate((e) => e.style.setProperty('width', '120px'));
  await list.evaluate((e) => (e.scrollLeft = 9999));
  const left = await list.evaluate((e) => e.scrollLeft);
  expect(left).toBeGreaterThan(0);
  writeFileSync(note(50), '# Altro titolo\n');
  await expect(item(50)).toContainText('Altro titolo');
  await expect(item(31)).toBeFocused();
  expect(await list.evaluate((e) => e.scrollLeft)).toBe(left);

  // Chi scrive nel filtro non perde il posto.
  const filter = list.getByRole('searchbox');
  await filter.focus();
  writeFileSync(note(50), '# Titolo di nuovo\n');
  await expect(item(50)).toContainText('Titolo di nuovo');
  await expect(filter).toBeFocused();
});

test('il documento aperto viene eliminato: lo si dice e si torna alla vista iniziale', async ({
  page,
}) => {
  await open(page);
  // Un documento creato mentre l'applicazione è aperta compare nell'elenco dei file.
  writeFileSync(join(folder, 'spec', 'note.md'), '# Note\n\nAppunti.\n');
  await page.getByRole('treeitem', { name: /note\.md/ }).click();
  await expect(page.getByText('Appunti.')).toBeVisible();

  rmSync(join(folder, 'spec', 'note.md'));
  // Mentre si apre la vista iniziale c'è anche lo stato del caricamento: si cerca l'avviso per il suo testo.
  await expect(
    page.getByRole('status').filter({ hasText: 'Il documento spec/note.md non esiste più' }),
  ).toBeVisible();
  await expect(graph(page)).toHaveAttribute('data-view', 'doc:requirements.md');
});
