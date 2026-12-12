import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Frame, type Page } from '@playwright/test';

// Diagrams (PLAN-1, stage 7; Requirements 13 and 15; ADR-004): drawing in the document view, embedded archyne,
// writing files and blocks, conflicts. Every test has its own folder and its own server.
const TOKEN = 'token-diagrams';
const PORT = 4794;
const URL = `http://127.0.0.1:${PORT}`;

/** A document with \r\n line endings and two blocks: writing a block must not touch the rest. */
const MODEL =
  '# Modello\r\n\r\nPrima.\r\n\r\n```mermaid\r\nflowchart LR\r\n  a[Inizio] --> b[Fine]\r\n```\r\n\r\nIn mezzo.\r\n\r\n```mermaid\r\nclassDiagram\r\n  class Requisito\r\n```\r\n\r\nDopo.\r\n';

let server: ChildProcess | undefined;
let folder: string;
const file = (path: string) => join(folder, 'spec', path);

test.describe.configure({ mode: 'serial' });

test.beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'visualspec-diagrams-'));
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
    server!.once('exit', (code) => fail(new Error(`The server exited: ${code}`)));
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

/** archyne's iframe, once it has loaded the diagram (`load` → `loaded`). */
async function editor(page: Page): Promise<Frame> {
  const handle = await page.locator('app-diagram-editor iframe').elementHandle();
  const frame = (await handle!.contentFrame())!;
  await frame.waitForLoadState();
  return frame;
}

/**
 * A user change in archyne: the new text enters the editor (so `getCode` returns it) and archyne sends it with
 * `change`, as after a change made with the mouse or in the text panel.
 */
async function change(page: Page, frame: Frame, code: string) {
  await page.evaluate((c) => {
    const iframe = document.querySelector<HTMLIFrameElement>('app-diagram-editor iframe')!;
    iframe.contentWindow!.postMessage({ type: 'load', code: c }, location.origin);
  }, code);
  await frame.evaluate(
    (c) => parent.postMessage({ type: 'change', code: c }, location.origin),
    code,
  );
}

test('the document view draws the diagrams in place of the Mermaid text', async ({ page }) => {
  await open(page, 'doc=spec%2Fmodel.md');
  const blocks = page.locator('.vs-diagram');
  await expect(blocks).toHaveCount(2);
  await expect(blocks.nth(0).locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
  await expect(blocks.nth(1).locator('.vs-diagram-svg svg')).toBeVisible({ timeout: 15000 });
  await expect(blocks.nth(0).locator('pre')).toBeHidden();
  await expect(blocks.nth(0)).toContainText('Inizio');
});

test('a block is edited in archyne: only the block is written, and closing goes back to the document', async ({
  page,
}) => {
  await open(page, 'doc=spec%2Fmodel.md');
  await page.locator('.vs-diagram').nth(1).getByRole('button', { name: 'Edit' }).click();
  await expect(page).toHaveURL(/diagram=1&edit=1/);
  const frame = await editor(page);
  // archyne receives the block and shows it.
  await expect(frame.getByText('Requisito').first()).toBeVisible({ timeout: 20000 });

  await change(page, frame, 'classDiagram\n  class Requisito\n  class Decisione\n');
  await expect(page.getByTestId('diagram-state')).toHaveText('Saved');
  expect(readFileSync(file('model.md'), 'utf8')).toBe(
    MODEL.replace(
      'classDiagram\r\n  class Requisito\r\n',
      'classDiagram\r\n  class Requisito\r\n  class Decisione\r\n',
    ),
  );

  await page.getByRole('button', { name: 'Close the editor' }).click();
  await expect(page).not.toHaveURL(/edit=1/);
  await expect(page.locator('.vs-diagram').nth(1)).toContainText('Decisione', { timeout: 15000 });
});

test('a block changed on disk during editing is a conflict, and the version is chosen', async ({
  page,
}) => {
  await open(page, 'doc=spec%2Fmodel.md&diagram=0&edit=1');
  const frame = await editor(page);
  await expect(frame.getByText('Inizio').first()).toBeVisible({ timeout: 20000 });
  // Without pending changes, a change on disk reloads by itself.
  writeFileSync(file('model.md'), MODEL.replace('b[Fine]', 'b[Arrivo]'));
  await expect(frame.getByText('Arrivo').first()).toBeVisible({ timeout: 10000 });

  // With a write that starts from an old text, the server refuses: the user is told. The change starts right after
  // the write on disk, before the watcher reports it.
  writeFileSync(file('model.md'), MODEL.replace('b[Fine]', 'b[Altrove]'));
  await change(page, frame, 'flowchart LR\n  a[Inizio] --> c[Mio]\n');
  await expect(page.getByTestId('diagram-conflict')).toBeVisible();
  expect(readFileSync(file('model.md'), 'utf8')).toContain('b[Altrove]');

  await page.getByRole('button', { name: 'Keep my version' }).click();
  await expect(page.getByTestId('diagram-conflict')).toHaveCount(0);
  await expect.poll(() => readFileSync(file('model.md'), 'utf8')).toContain('c[Mio]');
});

test('a diagram file opens from the list, is edited, and a new one is created', async ({
  page,
}) => {
  await open(page, 'view=requirements');
  await page.getByRole('treeitem', { name: /contesto\.mermaid/ }).click();
  const frame = await editor(page);
  await expect(frame.getByText('Utente').first()).toBeVisible({ timeout: 20000 });
  await change(page, frame, 'flowchart TD\n  x[Utente] --> z[Archivio]\n');
  await expect(page.getByTestId('diagram-state')).toHaveText('Saved');
  expect(readFileSync(file('diagrammi/contesto.mermaid'), 'utf8')).toBe(
    'flowchart TD\n  x[Utente] --> z[Archivio]\n',
  );

  await page.getByRole('button', { name: '+ New diagram' }).click();
  await page.getByRole('textbox', { name: 'Path of the new diagram' }).fill('diagrammi/stati');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/doc=spec%2Fdiagrammi%2Fstati\.mermaid/);
  await expect(page.getByRole('treeitem', { name: /stati\.mermaid/ })).toBeVisible();
  expect(readFileSync(file('diagrammi/stati.mermaid'), 'utf8')).toBe('flowchart TD\n');
});

test.describe('the editor and the theme', () => {
  // Inside the iframe `prefers-color-scheme` is VisualSpec's `color-scheme`, set for each theme in `styles.css`.
  // Emulating `colorScheme` would force the preference in every frame, archyne's too: so no emulation here.
  test.use({ colorScheme: null });

  test('archyne starts in VisualSpec theme and follows it when it changes (Requirement 19)', async ({
    page,
  }) => {
    const theme = (frame: Frame) => frame.evaluate(() => document.documentElement.dataset.theme);
    await open(page, 'view=requirements');
    await page.evaluate(() => localStorage.setItem('visualspec.theme', 'dark'));
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('treeitem', { name: /contesto\.mermaid/ }).click();
    const frame = await editor(page);
    await expect(frame.getByText('Utente').first()).toBeVisible({ timeout: 20000 });
    await expect.poll(() => theme(frame)).toBe('dark');
    // archyne saved no choice of its own: it is following VisualSpec, not remembering a theme.
    expect(await frame.evaluate(() => localStorage.getItem('graph:theme'))).toBeNull();

    await page.getByTitle('Light theme', { exact: true }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await expect.poll(() => theme(frame)).toBe('light');
    await page.getByTitle('Dark theme', { exact: true }).click();
    await expect.poll(() => theme(frame)).toBe('dark');
  });
});

test('a diagram created while the file list is being reread appears anyway', async ({ page }) => {
  await open(page, 'doc=spec%2Fmodel.md');
  await expect(page.getByRole('treeitem', { name: /contesto\.mermaid/ })).toBeVisible();
  // The reread after a change on disk answers with the list from before the diagram.
  let release = () => {};
  let answered = () => {};
  const released = new Promise<void>((ok) => (release = ok));
  const read = new Promise<void>((ok) => (answered = ok));
  let first = true;
  await page.route('**/api/files', async (route) => {
    if (!first) return route.continue();
    first = false;
    const response = await route.fetch();
    answered();
    await released;
    await route.fulfill({ response });
  });
  writeFileSync(file('requirements.md'), '# Requisiti\n\n## Requisito 1 - Altro titolo\n');
  await read;
  await page.getByRole('button', { name: '+ New diagram' }).click();
  await page.getByRole('textbox', { name: 'Path of the new diagram' }).fill('diagrammi/stati');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/doc=spec%2Fdiagrammi%2Fstati\.mermaid/);
  release();
  await expect(page.getByRole('treeitem', { name: /stati\.mermaid/ })).toBeVisible();
});
