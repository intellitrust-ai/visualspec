import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// Auto refresh (PLAN-1, stage 7; Requirement 13; ADR-008): the documents change on disk while the application is
// open, and several tabs stay aligned. Every test has its own copy of e2e/layout and its own server.
const TOKEN = 'token-refresh';
const PORT = 4795;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
const requirements = () => join(folder, 'spec', 'requirements.md');

test.describe.configure({ mode: 'serial' });

test.beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'visualspec-refresh-'));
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

test('a requirement added with an editor appears by itself, with the same selection', async ({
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
  // The view and the selected element stay (Requirement 13).
  await expect(graph(page)).toHaveAttribute('data-view', 'doc:requirements.md');
  await expect(page.getByTestId('detail')).toContainText('Req-2');
  expect(page.url()).toContain('view=doc%3Arequirements.md');
});

test('a node moved in one tab also moves in the other', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'en-US' });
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

test('whoever uses the file list by keyboard stays on their entry, without the list scrolling', async ({
  page,
}) => {
  const note = (n: number) => join(folder, 'spec', 'note', `nota-${n}.md`);
  mkdirSync(join(folder, 'spec', 'note'));
  for (let n = 10; n < 60; n++) writeFileSync(note(n), '# Note\n');
  await open(page);
  const list = page.locator('app-file-list');
  const item = (n: number) =>
    list.locator(`[role=treeitem]:has(> div > [data-key="file:spec/note/nota-${n}.md"])`);
  await expect(item(59)).toBeAttached();
  await item(30).focus();
  // The focused entry stays in view, but not where the browser would take it by itself.
  await list.evaluate((e) => (e.scrollTop += 60));
  const before = await list.evaluate((e) => e.scrollTop);
  expect(before).toBeGreaterThan(0);

  writeFileSync(note(50), '# New title\n');
  await expect(item(50)).toContainText('New title');
  await expect(item(30)).toBeFocused();
  expect(await list.evaluate((e) => e.scrollTop)).toBe(before);
  await page.keyboard.press('ArrowDown');
  await expect(item(31)).toBeFocused();

  // Not sideways either.
  await list.evaluate((e) => e.style.setProperty('width', '120px'));
  await list.evaluate((e) => (e.scrollLeft = 9999));
  const left = await list.evaluate((e) => e.scrollLeft);
  expect(left).toBeGreaterThan(0);
  writeFileSync(note(50), '# Another title\n');
  await expect(item(50)).toContainText('Another title');
  await expect(item(31)).toBeFocused();
  expect(await list.evaluate((e) => e.scrollLeft)).toBe(left);

  // Whoever types in the filter does not lose their place.
  const filter = list.getByRole('searchbox');
  await filter.focus();
  writeFileSync(note(50), '# Title again\n');
  await expect(item(50)).toContainText('Title again');
  await expect(filter).toBeFocused();
});

test('the open document is deleted: the user is told and the initial view comes back', async ({
  page,
}) => {
  await open(page);
  // A document created while the application is open appears in the file list.
  writeFileSync(join(folder, 'spec', 'note.md'), '# Notes\n\nSome notes.\n');
  await page.getByRole('treeitem', { name: /note\.md/ }).click();
  await expect(page.getByText('Some notes.')).toBeVisible();

  rmSync(join(folder, 'spec', 'note.md'));
  // While the initial view opens there is also the loading status: the notice is looked for by its text.
  await expect(
    page.getByRole('status').filter({ hasText: 'The document spec/note.md no longer exists' }),
  ).toBeVisible();
  await expect(graph(page)).toHaveAttribute('data-view', 'doc:requirements.md');
});
