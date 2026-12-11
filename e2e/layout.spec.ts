import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// Saved layout and link editing (PLAN-1, stage 6; Requirements 5 and 5.1; ADR-001, ADR-007).
// Every test has its own copy of e2e/layout and its own server, which the test itself restarts.
const TOKEN = 'token-layout';
const PORT = 4796;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
const layoutFile = () => join(folder, 'visualspec.layout');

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
    server!.once('exit', (code) => fail(new Error(`The server exited: ${code}`)));
  });
}

/** Stops the server as with Ctrl+C: the pending changes are written (ADR-001 D3). */
async function stop(): Promise<void> {
  const s = server;
  server = undefined;
  if (!s || s.exitCode !== null) return;
  await new Promise<void>((ok) => {
    s.once('exit', () => ok());
    s.kill('SIGINT');
  });
}

test.describe.configure({ mode: 'serial' });

test.beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'visualspec-layout-'));
  cpSync('e2e/layout', folder, { recursive: true });
  await start();
});
test.afterEach(stop);

const graph = (page: Page) => page.getByTestId('graph');
const node = (page: Page, id: string) => page.locator(`[data-testid=graph] [model-id="${id}"]`);

async function open(page: Page, view = 'doc:requirements.md') {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await page.goto(`${URL}/?view=${view}`);
  await expect(graph(page)).toHaveAttribute('data-view', view);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
}

/** Position of the node in the model (`translate(x,y)`), independent of the view's zoom and pan. */
async function position(page: Page, id: string): Promise<{ x: number; y: number }> {
  const t = (await node(page, id).getAttribute('transform')) ?? '';
  const m = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(t);
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
}

async function drag(page: Page, id: string, dx: number, dy: number) {
  const box = (await node(page, id).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 5 });
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}

test('a view stays automatic until it is changed, then it is fixed whole', async ({ page }) => {
  await open(page);
  await expect(graph(page)).toHaveAttribute('data-fixed', 'false');
  expect(existsSync(layoutFile())).toBe(false);

  await drag(page, 'Req-2', 150, 60);
  await expect(graph(page)).toHaveAttribute('data-fixed', 'true');
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toContain('%% doc:requirements.md node Req-2 ');
  const text = readFileSync(layoutFile(), 'utf8');
  // All the nodes and all the links, not only the moved one (ADR-007 D2).
  for (const id of ['Req-1', 'Req-1.1', 'Req-1.2', 'Req-2'])
    expect(text).toContain(`%% doc:requirements.md node ${id} `);
  expect(text).toContain('%% doc:requirements.md edge Req-1>containment>Req-1.1 ');
  expect(text).toContain('%% doc:requirements.md edge Req-2>related>Req-1 ');
});

test('after the drag a link bend sits halfway between the nodes (ADR-007 D4)', async ({ page }) => {
  await open(page);
  await drag(page, 'Req-1.1', 300, 200);
  const key = 'Req-1>containment>Req-1.1';
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toContain(`%% doc:requirements.md edge ${key} `);
  const line = readFileSync(layoutFile(), 'utf8')
    .split('\n')
    .find((l) => l.includes(` edge ${key} `))!;
  const shape = JSON.parse(line.slice(line.indexOf('{'))) as { points: [number, number][] };
  // The box of a node in the model: position and size, without the view's zoom or pan.
  const box = async (id: string) => {
    const { y } = await position(page, id);
    const height = await node(page, id).evaluate((e) => (e as SVGGraphicsElement).getBBox().height);
    return { top: y, bottom: y + height };
  };
  const parent = await box('Req-1');
  const child = await box('Req-1.1');
  // The horizontal segment, between the parent's bottom and the child's top, does not hug either of them.
  const ys = shape.points.map((p) => p[1]);
  expect(ys.length).toBeGreaterThan(0);
  for (const y of ys) {
    expect(y).toBeGreaterThan(parent.bottom + 20);
    expect(y).toBeLessThan(child.top - 20);
  }
});

/** The saved entries of a view: node positions and link vertices. */
function saved(view: string): {
  nodes: Record<string, [number, number]>;
  links: Record<string, [number, number][]>;
} {
  const nodes: Record<string, [number, number]> = {};
  const links: Record<string, [number, number][]> = {};
  for (const line of readFileSync(layoutFile(), 'utf8').split('\n')) {
    const m = /^%% (\S+) (node|edge) (\S+) (.*)$/.exec(line);
    if (!m || m[1] !== view) continue;
    if (m[2] === 'node') {
      const { x, y } = JSON.parse(m[4]!) as { x: number; y: number };
      nodes[m[3]!] = [x, y];
    } else links[m[3]!] = (JSON.parse(m[4]!) as { points?: [number, number][] }).points ?? [];
  }
  return { nodes, links };
}

test('several selected nodes move together, with the links between them (Requirement 5)', async ({
  page,
}) => {
  await open(page);
  // First the view is fixed, so the starting positions are in the file.
  await page.getByRole('button', { name: 'Manual layout' }).click();
  const view = 'doc:requirements.md';
  await expect.poll(() => existsSync(layoutFile()) && saved(view).nodes['Req-1.1']).toBeTruthy();
  const before = saved(view);
  const inner = 'Req-1>containment>Req-1.1';
  const fixedNode = 'Req-1.2';

  await node(page, 'Req-1').click();
  await node(page, 'Req-1.1').click({ modifiers: ['Shift'] });
  await expect(node(page, 'Req-1.1')).toHaveClass(/vs-selected/);
  await expect(node(page, 'Req-1')).toHaveClass(/vs-selected/);
  await drag(page, 'Req-1.1', 120, 80);

  await expect.poll(() => saved(view).nodes['Req-1']?.[0]).not.toBe(before.nodes['Req-1']![0]);
  const after = saved(view);
  const delta = (id: string) => [
    after.nodes[id]![0] - before.nodes[id]![0],
    after.nodes[id]![1] - before.nodes[id]![1],
  ];
  const [dx, dy] = delta('Req-1.1');
  expect(Math.abs(dx!)).toBeGreaterThan(20);
  expect(delta('Req-1')).toEqual([dx, dy]);
  expect(delta(fixedNode)).toEqual([0, 0]);
  // The link between the two moved nodes moved whole.
  expect(after.links[inner]).toEqual(before.links[inner]!.map(([x, y]) => [x + dx!, y + dy!]));

  // A click on the background removes the selection; with Shift a lasso selects the nodes entirely inside it.
  const box = (await graph(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 5);
  await expect(page.locator('[data-testid=graph] .vs-selected')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fit' }).click();
  const a = (await node(page, 'Req-2').boundingBox())!;
  const b = (await node(page, 'Req-1').boundingBox())!;
  const left = Math.min(a.x, b.x) - 10;
  const top = Math.min(a.y, b.y) - 10;
  const right = Math.max(a.x + a.width, b.x + b.width) + 10;
  const bottom = Math.max(a.y + a.height, b.y + b.height) + 10;
  await page.keyboard.down('Shift');
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move((left + right) / 2, (top + bottom) / 2, { steps: 5 });
  await expect(page.locator('[data-testid=graph] .vs-lasso')).toHaveCount(1);
  await page.mouse.move(right, bottom, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('[data-testid=graph] .vs-lasso')).toHaveCount(0);
  await expect(node(page, 'Req-1')).toHaveClass(/vs-selected/);
  await expect(node(page, 'Req-2')).toHaveClass(/vs-selected/);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid=graph] .vs-selected')).toHaveCount(0);
});

test('moves a node, restarts the server and finds the position again', async ({ page }) => {
  await open(page);
  const before = await position(page, 'Req-2');
  await drag(page, 'Req-2', 160, 80);
  const moved = await position(page, 'Req-2');
  expect(moved.x).not.toBe(before.x);
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toContain(`%% doc:requirements.md node Req-2 {"x":${Math.round(moved.x)},`);

  await stop();
  await start();
  await open(page);
  await expect(graph(page)).toHaveAttribute('data-fixed', 'true');
  expect(await position(page, 'Req-2')).toEqual({ x: Math.round(moved.x), y: Math.round(moved.y) });
});

test('a new requirement in a fixed view goes below its parent, without moving the others', async ({
  page,
}) => {
  await open(page);
  await drag(page, 'Req-2', 100, 0);
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toContain('%% doc:requirements.md node Req-2 ');
  const others = Object.fromEntries(
    await Promise.all(
      ['Req-1', 'Req-1.1', 'Req-1.2', 'Req-2'].map(async (id) => [id, await position(page, id)]),
    ),
  );

  // The document changes while the server is stopped (auto refresh is tested in e2e/refresh.spec.ts).
  await stop();
  const req = join(folder, 'spec', 'requirements.md');
  writeFileSync(req, readFileSync(req, 'utf8') + '\n## Requisito 1.3 - Accesso con token\n');
  await start();
  await open(page);
  await expect(node(page, 'Req-1.3')).toBeAttached();
  for (const [id, p] of Object.entries(others)) expect(await position(page, id)).toEqual(p);
  const parent = await position(page, 'Req-1');
  const child = await position(page, 'Req-1.3');
  expect(child.y).toBeGreaterThan(parent.y);
  // The new node's position is saved at once (ADR-007 D3).
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toContain('%% doc:requirements.md node Req-1.3 ');
});

test('a link route is changed and the layout goes back to automatic', async ({ page }) => {
  await open(page);
  const link = page.locator('[model-id="Req-2>related>Req-1"] [joint-selector="wrapper"]');
  await link.click({ force: true });
  const bar = page.getByRole('group', { name: 'Link route' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'Straight' }).click();
  await expect(bar.getByRole('button', { name: 'Straight' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"straight"/);
  // The straight route loses its vertices at once (ADR-007 D4).
  expect(readFileSync(layoutFile(), 'utf8')).not.toMatch(
    /%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"straight","points"/,
  );
  // Moving a node, the straight link stays straight (ADR-007 D4).
  await drag(page, 'Req-2', 60, 40);
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md node Req-2 /);
  await page.waitForTimeout(800);
  expect(readFileSync(layoutFile(), 'utf8')).toMatch(
    /%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"straight"/,
  );
  await link.click({ force: true });
  await bar.getByRole('button', { name: 'Orthogonal' }).click();
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"orthogonal"/);

  // The automatic layout in the default direction writes nothing (ADR-001 D2).
  await page.getByRole('button', { name: 'Automatic layout downwards' }).click();
  await expect(graph(page)).toHaveAttribute('data-fixed', 'false');
  await expect.poll(() => readFileSync(layoutFile(), 'utf8')).toBe('%% visualspec:layout v1\n');
});

test('orphan entries are deleted with the dedicated command', async ({ page }) => {
  await stop();
  writeFileSync(
    layoutFile(),
    '%% visualspec:layout v1\n%% doc:requirements.md node Req-9 {"x":0,"y":0}\n%% doc:requirements.md node Req-1 {"x":0,"y":0}\n',
  );
  await start();
  await open(page);
  await page.getByRole('button', { name: 'Remove 1 orphan entry' }).click();
  await expect(page.getByRole('button', { name: /orphan entr/ })).toHaveCount(0);
  expect(readFileSync(layoutFile(), 'utf8')).not.toContain('Req-9');
});

test('the automatic layout direction is chosen, and the manual layout fixes the view', async ({
  page,
}) => {
  await open(page);
  const modes = page.getByRole('group', { name: 'Layout' });
  await expect(modes.getByRole('button', { name: 'Automatic layout downwards' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await modes.getByRole('button', { name: 'Automatic layout upwards' }).click();
  await expect(graph(page)).toHaveAttribute('data-direction', 'up');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  // The arrows go up: Req-2 (related to Req-1) and the children stay below Req-1 (ADR-007 D1).
  const req1 = await position(page, 'Req-1');
  expect((await position(page, 'Req-2')).y).toBeGreaterThan(req1.y);
  expect((await position(page, 'Req-1.1')).y).toBeGreaterThan(req1.y);
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toBe('%% visualspec:layout v1\n%% doc:requirements.md view {"direction":"up"}\n');

  // The direction stays after a restart.
  await stop();
  await start();
  await open(page);
  await expect(graph(page)).toHaveAttribute('data-direction', 'up');

  await modes.getByRole('button', { name: 'Manual layout' }).click();
  await expect(graph(page)).toHaveAttribute('data-fixed', 'true');
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md view \{"direction":"up"}\n%% doc:requirements.md node Req-1 /);
});

/** Zoom and pan of the drawn view. */
async function transform(page: Page): Promise<number[]> {
  const t = await page
    .locator('[data-testid=graph] .joint-layers')
    .first()
    .getAttribute('transform');
  return (t?.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
}

/** The same frame: in the file the origin is rounded to integers (ADR-001 D3). */
const same = (a: number[], b: number[]) =>
  a.length === b.length && a.every((n, i) => Math.abs(n - b[i]!) <= 1);

test('the frame of a view is saved and found again, also arriving from an external node', async ({
  page,
}) => {
  // An ADR that satisfies Req-2: in its view Req-2 is an external node, which opens Req-2's view.
  await stop();
  mkdirSync(join(folder, 'spec', 'decisions'));
  writeFileSync(
    join(folder, 'spec', 'decisions', 'ADR-001-prova.md'),
    '# ADR 001 - Prova\n\n- **Stato:** ✅ accettato\n- **Soddisfa:** Req-2\n',
  );
  await start();
  await open(page, 'Req-2');
  await page.getByRole('button', { name: 'Zoom out' }).click();
  // The frame is saved after a pause, and the user sees the save state (Requirement 5).
  const state = page.getByTestId('save-state');
  await expect(state).toHaveText('Saving…');
  expect(existsSync(layoutFile())).toBe(false);
  await expect(state).toHaveText('Saved');
  await expect(state).toHaveText('');
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toMatch(/^%% visualspec:layout v1\n%% Req-2 view \{"zoom":0\.8,"origin":\[-?\d+,-?\d+\]\}\n$/);
  // The frame does not fix the view (ADR-007 D2).
  await expect(graph(page)).toHaveAttribute('data-fixed', 'false');
  const left = await transform(page);

  // Arriving from an external node the view is as the user left it, with the node selected.
  await open(page, 'ADR-001');
  await node(page, 'Req-2').click();
  await expect(graph(page)).toHaveAttribute('data-view', 'Req-2');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('detail')).toContainText('Req-2');
  await expect.poll(async () => same(await transform(page), left)).toBe(true);

  // And after a restart.
  await stop();
  await start();
  await open(page, 'Req-2');
  await expect.poll(async () => same(await transform(page), left)).toBe(true);
});

test('changing project: the pending changes are written and another project opens (Requirement 7)', async ({
  page,
}) => {
  // Two projects in the same folder: the picker starts again from there.
  await stop();
  const base = mkdtempSync(join(tmpdir(), 'visualspec-projects-'));
  cpSync('e2e/layout', join(base, 'first'), { recursive: true });
  cpSync('e2e/warnings', join(base, 'second'), { recursive: true });
  folder = join(base, 'first');
  await start();

  await open(page);
  await drag(page, 'Req-2', 150, 60);
  // At once, before the save wait expires.
  await page.getByRole('button', { name: 'Change project' }).click();
  await expect(page.getByRole('heading', { name: 'Choose the project folder' })).toBeVisible();
  expect(readFileSync(layoutFile(), 'utf8')).toContain('%% doc:requirements.md node Req-2 ');
  expect(page.url()).not.toContain('view=');

  await page.getByRole('button', { name: 'second' }).click();
  await page.getByRole('button', { name: 'Open this folder' }).click();
  await expect(page.locator('.project')).toHaveText('second');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
});
