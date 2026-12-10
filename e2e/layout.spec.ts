import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// Layout salvato e modifica delle frecce (PLAN-1, tappa 6; Requisiti 5 e 5.1; ADR-001, ADR-007).
// Ogni prova ha la sua copia di e2e/layout e il suo server, che la prova stessa riavvia.
const TOKEN = 'token-layout';
const PORT = 4796;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
const layoutFile = () => join(folder, 'spec', 'visualspec.layout');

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

/** Ferma il server come con Ctrl+C: le modifiche in attesa vengono scritte (ADR-001 D3). */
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

/** Posizione del nodo nel modello (`translate(x,y)`), indipendente da zoom e spostamento della vista. */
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

test('una vista resta automatica finché non la si modifica, poi è fissata per intero', async ({
  page,
}) => {
  await open(page);
  await expect(graph(page)).toHaveAttribute('data-fixed', 'false');
  expect(existsSync(layoutFile())).toBe(false);

  await drag(page, 'Req-2', 150, 60);
  await expect(graph(page)).toHaveAttribute('data-fixed', 'true');
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toContain('%% doc:requirements.md node Req-2 ');
  const text = readFileSync(layoutFile(), 'utf8');
  // Tutti i nodi e tutti i collegamenti, non solo quello spostato (ADR-007 D2).
  for (const id of ['Req-1', 'Req-1.1', 'Req-1.2', 'Req-2'])
    expect(text).toContain(`%% doc:requirements.md node ${id} `);
  expect(text).toContain('%% doc:requirements.md edge Req-1>containment>Req-1.1 ');
  expect(text).toContain('%% doc:requirements.md edge Req-2>related>Req-1 ');
});

test('dopo il trascinamento la piega di un collegamento sta a metà strada tra i nodi (ADR-007 D4)', async ({
  page,
}) => {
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
  // Il riquadro di un nodo nel modello: posizione e misure, senza zoom né spostamento della vista.
  const box = async (id: string) => {
    const { y } = await position(page, id);
    const height = await node(page, id).evaluate((e) => (e as SVGGraphicsElement).getBBox().height);
    return { top: y, bottom: y + height };
  };
  const parent = await box('Req-1');
  const child = await box('Req-1.1');
  // Il tratto orizzontale, tra il fondo del padre e la cima del figlio, non è addossato a nessuno dei due.
  const ys = shape.points.map((p) => p[1]);
  expect(ys.length).toBeGreaterThan(0);
  for (const y of ys) {
    expect(y).toBeGreaterThan(parent.bottom + 20);
    expect(y).toBeLessThan(child.top - 20);
  }
});

/** Le voci salvate di una vista: posizioni dei nodi e snodi dei collegamenti. */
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

test('più nodi selezionati si spostano insieme, con i collegamenti tra loro (Requisito 5)', async ({
  page,
}) => {
  await open(page);
  // Prima si fissa la vista, così le posizioni di partenza sono nel file.
  await page.getByRole('button', { name: 'Layout manuale' }).click();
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
  // Il collegamento tra i due nodi spostati si è spostato intero.
  expect(after.links[inner]).toEqual(before.links[inner]!.map(([x, y]) => [x + dx!, y + dy!]));

  // Un clic sullo sfondo toglie la selezione; con Shift un riquadro seleziona i nodi interamente al suo interno.
  const box = (await graph(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 5);
  await expect(page.locator('[data-testid=graph] .vs-selected')).toHaveCount(0);
  await page.getByRole('button', { name: 'Adatta' }).click();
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

test('sposta un nodo, riavvia il server e ritrova la posizione', async ({ page }) => {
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

test('un requisito nuovo in una vista fissata va sotto il padre, senza spostare gli altri', async ({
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

  // Il documento cambia mentre il server è fermo: l'aggiornamento automatico arriva nella tappa 7.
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
  // La posizione del nodo nuovo è salvata subito (ADR-007 D3).
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toContain('%% doc:requirements.md node Req-1.3 ');
});

test('si modifica il percorso di un collegamento e si torna al layout automatico', async ({
  page,
}) => {
  await open(page);
  const link = page.locator('[model-id="Req-2>related>Req-1"] [joint-selector="wrapper"]');
  await link.click({ force: true });
  const bar = page.getByRole('group', { name: 'Percorso del collegamento' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'Diretto' }).click();
  await expect(bar.getByRole('button', { name: 'Diretto' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"straight"/);
  // Il percorso diretto perde subito gli snodi (ADR-007 D4).
  expect(readFileSync(layoutFile(), 'utf8')).not.toMatch(
    /%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"straight","points"/,
  );
  // Spostando un nodo, il collegamento diretto resta diretto (ADR-007 D4).
  await drag(page, 'Req-2', 60, 40);
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md node Req-2 /);
  await page.waitForTimeout(800);
  expect(readFileSync(layoutFile(), 'utf8')).toMatch(
    /%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"straight"/,
  );
  await link.click({ force: true });
  await bar.getByRole('button', { name: 'Ortogonale' }).click();
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md edge Req-2>related>Req-1 \{"route":"orthogonal"/);

  // Il layout automatico nella direzione predefinita non scrive nulla (ADR-001 D2).
  await page.getByRole('button', { name: 'Layout automatico verso il basso' }).click();
  await expect(graph(page)).toHaveAttribute('data-fixed', 'false');
  await expect.poll(() => readFileSync(layoutFile(), 'utf8')).toBe('%% visualspec:layout v1\n');
});

test('le voci orfane si eliminano con il comando dedicato', async ({ page }) => {
  await stop();
  writeFileSync(
    layoutFile(),
    '%% visualspec:layout v1\n%% doc:requirements.md node Req-9 {"x":0,"y":0}\n%% doc:requirements.md node Req-1 {"x":0,"y":0}\n',
  );
  await start();
  await open(page);
  await page.getByRole('button', { name: 'Elimina 1 voce orfana' }).click();
  await expect(page.getByRole('button', { name: /voce orfana/ })).toHaveCount(0);
  expect(readFileSync(layoutFile(), 'utf8')).not.toContain('Req-9');
});

test('si sceglie la direzione del layout automatico, e il layout manuale fissa la vista', async ({
  page,
}) => {
  await open(page);
  const modes = page.getByRole('group', { name: 'Layout' });
  await expect(
    modes.getByRole('button', { name: 'Layout automatico verso il basso' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await modes.getByRole('button', { name: 'Layout automatico verso l’alto' }).click();
  await expect(graph(page)).toHaveAttribute('data-direction', 'up');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  // Le frecce salgono: Req-2 (correlato a Req-1) e i figli stanno sotto Req-1 (ADR-007 D1).
  const req1 = await position(page, 'Req-1');
  expect((await position(page, 'Req-2')).y).toBeGreaterThan(req1.y);
  expect((await position(page, 'Req-1.1')).y).toBeGreaterThan(req1.y);
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toBe('%% visualspec:layout v1\n%% doc:requirements.md view {"direction":"up"}\n');

  // La direzione resta dopo un riavvio.
  await stop();
  await start();
  await open(page);
  await expect(graph(page)).toHaveAttribute('data-direction', 'up');

  await modes.getByRole('button', { name: 'Layout manuale' }).click();
  await expect(graph(page)).toHaveAttribute('data-fixed', 'true');
  await expect
    .poll(() => readFileSync(layoutFile(), 'utf8'))
    .toMatch(/%% doc:requirements.md view \{"direction":"up"}\n%% doc:requirements.md node Req-1 /);
});

/** Zoom e spostamento della vista disegnata. */
async function transform(page: Page): Promise<number[]> {
  const t = await page
    .locator('[data-testid=graph] .joint-layers')
    .first()
    .getAttribute('transform');
  return (t?.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
}

/** La stessa inquadratura: nel file l'origine è arrotondata a numeri interi (ADR-001 D3). */
const same = (a: number[], b: number[]) =>
  a.length === b.length && a.every((n, i) => Math.abs(n - b[i]!) <= 1);

test("l'inquadratura di una vista si salva e si ritrova, anche arrivando da un nodo esterno", async ({
  page,
}) => {
  // Un ADR che soddisfa Req-2: nella sua vista Req-2 è un nodo esterno, che apre la vista di Req-2.
  await stop();
  mkdirSync(join(folder, 'spec', 'decisions'));
  writeFileSync(
    join(folder, 'spec', 'decisions', 'ADR-001-prova.md'),
    '# ADR 001 - Prova\n\n- **Stato:** ✅ accettato\n- **Soddisfa:** Req-2\n',
  );
  await start();
  await open(page, 'Req-2');
  await page.getByRole('button', { name: 'Riduci' }).click();
  // L'inquadratura si salva dopo una pausa, e l'utente vede lo stato del salvataggio (Requisito 5).
  const state = page.getByTestId('save-state');
  await expect(state).toHaveText('Salvataggio…');
  expect(existsSync(layoutFile())).toBe(false);
  await expect(state).toHaveText('Salvato');
  await expect(state).toHaveText('');
  await expect
    .poll(() => existsSync(layoutFile()) && readFileSync(layoutFile(), 'utf8'))
    .toMatch(/^%% visualspec:layout v1\n%% Req-2 view \{"zoom":0\.8,"origin":\[-?\d+,-?\d+\]\}\n$/);
  // L'inquadratura non fissa la vista (ADR-007 D2).
  await expect(graph(page)).toHaveAttribute('data-fixed', 'false');
  const left = await transform(page);

  // Arrivando da un nodo esterno la vista è come l'utente l'ha lasciata, con il nodo selezionato.
  await open(page, 'ADR-001');
  await node(page, 'Req-2').click();
  await expect(graph(page)).toHaveAttribute('data-view', 'Req-2');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('detail')).toContainText('Req-2');
  await expect.poll(async () => same(await transform(page), left)).toBe(true);

  // E dopo un riavvio.
  await stop();
  await start();
  await open(page, 'Req-2');
  await expect.poll(async () => same(await transform(page), left)).toBe(true);
});

test('si cambia progetto: le modifiche in attesa vengono scritte e si apre un altro progetto (Requisito 7)', async ({
  page,
}) => {
  // Due progetti nella stessa cartella: il selettore riparte da lì.
  await stop();
  const base = mkdtempSync(join(tmpdir(), 'visualspec-progetti-'));
  cpSync('e2e/layout', join(base, 'primo'), { recursive: true });
  cpSync('e2e/avvisi', join(base, 'secondo'), { recursive: true });
  folder = join(base, 'primo');
  await start();

  await open(page);
  await drag(page, 'Req-2', 150, 60);
  // Subito, prima che scada l'attesa del salvataggio.
  await page.getByRole('button', { name: 'Cambia progetto' }).click();
  await expect(
    page.getByRole('heading', { name: 'Scegli la cartella del progetto' }),
  ).toBeVisible();
  expect(readFileSync(layoutFile(), 'utf8')).toContain('%% doc:requirements.md node Req-2 ');
  expect(page.url()).not.toContain('view=');

  await page.getByRole('button', { name: 'secondo' }).click();
  await page.getByRole('button', { name: 'Apri questa cartella' }).click();
  await expect(page.locator('.project')).toHaveText('secondo');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
});
