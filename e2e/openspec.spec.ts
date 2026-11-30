import { spawn, type ChildProcess } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// Il formato OpenSpec (PLAN-2, tappa 5; Requisito 22; ADR-014) sul progetto di esempio dei test del nucleo, copiato
// in una cartella temporanea: ogni prova ha la sua copia e il suo server.
const TOKEN = 'token-openspec';
const PORT = 4792;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
/** Senza `spec/` la cartella delle specifiche è il progetto, e il layout sta lì (format-archcentric.md, sezione 1). */
const layoutFile = () => join(folder, 'visualspec.layout');
const layout = () => (existsSync(layoutFile()) ? readFileSync(layoutFile(), 'utf8') : '');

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

function write(files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    const target = join(folder, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}

test.describe.configure({ mode: 'serial' });
test.beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'visualspec-openspec-'));
  cpSync('packages/core/test/formats/openspec', folder, { recursive: true });
  await start();
});
test.afterEach(stop);

const graph = (page: Page) => page.getByTestId('graph');
const node = (page: Page, id: string) => page.locator(`[data-testid=graph] [model-id="${id}"]`);
const entry = (page: Page, name: string) =>
  page.getByRole('treeitem', { name, exact: true }).locator('.entry').first();

async function open(page: Page, view: string) {
  await page.goto(`${URL}/?view=${encodeURIComponent(view)}`);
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

test('si apre come OpenSpec, con le viste di capability e change e i nomi al posto degli identificatori', async ({
  page,
}) => {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await expect(graph(page)).toHaveAttribute('data-view', 'dir:specs');
  // In cima la vista d'insieme, poi le cartelle: specs/ e changes/ aprono la loro vista, una change la sua.
  await expect(entry(page, "Vista d'insieme")).toBeVisible();
  for (const key of ['dir:specs', 'dir:changes', 'dir:changes/add-2fa'])
    await expect(page.locator(`[data-key="${key}"]`)).toBeVisible();
  await expect(page.locator('[data-key="dir:changes/add-2fa"]')).toContainText('in corso');
  await expect(node(page, 'cap:auth/user-auth#user-login')).toContainText('User login');
  await expect(node(page, 'cap:auth/user-auth#user-login')).not.toContainText('cap:');

  // La vista di una change: le decisioni e le capability che tocca, con l'operazione sul collegamento.
  await open(page, 'change:add-2fa');
  await expect(node(page, 'change:add-2fa')).toContainText('2 decisioni');
  await expect(node(page, 'change:add-2fa')).toContainText('in corso');
  // L'avanzamento dei compiti, accanto al numero delle decisioni (Requisito 3.1).
  await expect(node(page, 'change:add-2fa')).toContainText('2 di 4 fatti');
  await expect(node(page, 'cap:notifications')).toBeAttached();
  await expect(node(page, 'cap:notifications#login-alert')).toHaveCount(0);
  await expect(graph(page)).toContainText('Aggiunge');
  await expect(graph(page)).toContainText('Modifica');
  // Da sinistra a destra, come la vista di un ADR: le decisioni stanno a destra della change.
  expect((await position(page, 'change:add-2fa/D1')).x).toBeGreaterThan(
    (await position(page, 'change:add-2fa')).x,
  );

  // Dalla capability si apre la vista della delta, con i requisiti che tocca e la change esterna; il requisito
  // modificato: il dettaglio mostra il testo proposto accanto all'attuale.
  await node(page, 'cap:auth/user-auth').click();
  await expect(graph(page)).toHaveAttribute(
    'data-view',
    'doc:changes/add-2fa/specs/auth/user-auth/spec.md',
  );
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await expect(node(page, 'cap:auth/user-auth#two-factor-login')).toBeAttached();
  await expect(node(page, 'change:add-2fa')).toHaveAttribute('data-external', 'true');
  const detail = page.getByTestId('detail');
  await node(page, 'cap:auth/user-auth#user-login').click();
  await expect(detail.locator('h2').first()).toHaveText('User login');
  await expect(detail.getByTestId('proposed')).toContainText('Testo proposto da add-2fa');
  await expect(detail.locator('.proposed')).toContainText('followed by a one-time code');
  await expect(detail).toContainText('Capability');
});

test('i file di una change: la proposta e i compiti come testo, il design con le sole decisioni (ADR-012 D5)', async ({
  page,
}) => {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  const tree = page.getByRole('tree', { name: 'File del progetto' });
  const selected = tree.locator('[role=treeitem][aria-selected=true] > div > .entry');
  const file = (name: string) => `file:openspec/changes/add-2fa/${name}`;

  // La proposta e i compiti si aprono come testo; il selettore porta al grafo della change.
  for (const name of ['tasks.md', 'proposal.md']) {
    await tree.locator(`[data-key="${file(name)}"]`).click();
    await expect(page).toHaveURL(/mode=document/);
    await expect(page).toHaveURL(new RegExp(`doc=openspec%2Fchanges%2Fadd-2fa%2F${name}`));
    await expect(selected).toHaveAttribute('data-key', file(name));
  }
  await page.getByText('Grafo', { exact: true }).click();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:add-2fa');
  await expect(node(page, 'cap:auth/user-auth')).toBeAttached();

  // Il design: la change e le sue decisioni, senza le capability che la change tocca.
  await tree.locator(`[data-key="${file('design.md')}"]`).click();
  await expect(graph(page)).toHaveAttribute('data-view', 'doc:changes/add-2fa/design.md');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await expect(node(page, 'change:add-2fa/D1')).toBeVisible();
  await expect(node(page, 'change:add-2fa')).toBeVisible();
  await expect(node(page, 'cap:auth/user-auth')).toHaveCount(0);
  await expect(selected).toHaveAttribute('data-key', file('design.md'));
  // Il selettore apre design.md, il file da cui si è arrivati, non la proposta della change.
  await page.getByText('Documento', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page).toHaveURL(/doc=openspec%2Fchanges%2Fadd-2fa%2Fdesign\.md/);
});

test('una change senza proposal.md: il selettore apre il suo primo documento, e da un suo file torna a quel file', async ({
  page,
}) => {
  const path = 'openspec/changes/no-proposal';
  const doc = (name: string) => new RegExp(`doc=${encodeURIComponent(`${path}/${name}`)}`);
  write({
    [`${path}/design.md`]: '## Decisions\n\n### One\nText.\n',
    [`${path}/specs/audit/spec.md`]: '## ADDED Requirements\n\n### Requirement: Trail\nText.\n',
  });
  await page.goto(`${URL}/?token=${TOKEN}`);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  const tree = page.getByRole('tree', { name: 'File del progetto' });
  const folderEntry = tree.locator('[data-key="dir:changes/no-proposal"]');
  await expect(folderEntry).toBeVisible();
  // Dalla cartella: il selettore c'è, e apre il primo documento della change.
  await folderEntry.click();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:no-proposal');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await page.getByText('Documento', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page).toHaveURL(doc('design.md'));

  // Dai compiti: il grafo della change, e di nuovo i compiti.
  write({ [`${path}/tasks.md`]: '- [x] Done\n- [ ] To do\n' });
  await tree.locator(`[data-key="file:${path}/tasks.md"]`).click();
  await expect(page).toHaveURL(doc('tasks.md'));
  await page.getByText('Grafo', { exact: true }).click();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:no-proposal');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await page.getByText('Documento', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page).toHaveURL(doc('tasks.md'));
});

test("l'archiviazione di una change non sposta i nodi e non riscrive il layout (Requisito 22.5)", async ({
  page,
}) => {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await open(page, 'change:add-2fa');
  await drag(page, 'change:add-2fa', 0, 120);
  await expect.poll(layout).toContain('%% change:add-2fa node change:add-2fa ');
  const change = await position(page, 'change:add-2fa');
  const decision = await position(page, 'change:add-2fa/D2');

  await open(page, 'cap:auth/user-auth');
  await drag(page, 'cap:auth/user-auth#two-factor-login', 160, 0);
  await expect
    .poll(layout)
    .toContain('%% cap:auth/user-auth node cap:auth/user-auth#two-factor-login ');
  const added = await position(page, 'cap:auth/user-auth#two-factor-login');
  const saved = layout();

  // L'archiviazione: la change va in archivio e le sue delta si applicano alle specifiche.
  const spec = 'openspec/specs/auth/user-auth/spec.md';
  const current = readFileSync(join(folder, spec), 'utf8');
  renameSync(
    join(folder, 'openspec/changes/add-2fa'),
    join(folder, 'openspec/changes/archive/2026-11-24-add-2fa'),
  );
  write({
    [spec]: current.replace(
      '### Requirement: Session expiry',
      '### Requirement: Two-factor login\nThe system SHALL ask for a one-time code.\n\n### Requirement: Session expiry',
    ),
    'openspec/specs/notifications/spec.md':
      '# Notifications\n\n## Requirements\n\n### Requirement: Login alert\nThe system SHALL email users.\n',
  });
  await expect
    .poll(async () => {
      const r = await page.request.get(`${URL}/api/element?id=change:add-2fa`);
      return r.ok() ? ((await r.json()) as { status?: string }).status : undefined;
    })
    .toBe('archived');

  await open(page, 'change:add-2fa');
  expect(await position(page, 'change:add-2fa')).toEqual(change);
  expect(await position(page, 'change:add-2fa/D2')).toEqual(decision);
  // Le delta archiviate non collegano niente: i requisiti esterni escono dalla vista.
  await expect(node(page, 'cap:notifications#login-alert')).toHaveCount(0);
  await open(page, 'cap:auth/user-auth');
  expect(await position(page, 'cap:auth/user-auth#two-factor-login')).toEqual(added);
  await node(page, 'cap:auth/user-auth#two-factor-login').click();
  // Lo stato con il nome di OpenSpec (ADR-014 D6): il requisito, ora nella specifica, è in vigore.
  await expect(page.getByTestId('detail')).toContainText('in vigore');
  expect(layout()).toBe(saved);
});

test('una vista creata sul disco mentre la sua richiesta è in corso si apre, senza tornare alla vista iniziale (ADR-008 D4)', async ({
  page,
}) => {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await expect(graph(page)).toHaveAttribute('data-view', 'dir:specs');
  // La prima richiesta della vista ha la risposta di prima (404), ma arriva dopo la notifica del cambiamento.
  let release!: () => void;
  const released = new Promise<void>((r) => (release = r));
  let answered!: () => void;
  const answeredBefore = new Promise<void>((r) => (answered = r));
  let first = true;
  await page.route(/\/api\/view\?.*id=change(:|%3A)late/, async (route) => {
    if (!first) return route.continue();
    first = false;
    const response = await route.fetch();
    expect(response.status()).toBe(404);
    answered();
    await released;
    await route.fulfill({ response });
  });
  await page.goto(`${URL}/?view=${encodeURIComponent('change:late')}`);
  await answeredBefore;
  write({ 'openspec/changes/late/proposal.md': '# Proposal: Late\n' });
  // La notifica è arrivata: l'elenco dei file è già quello nuovo.
  // La cartella della change e la sua proposta.
  await expect(page.getByRole('treeitem', { name: /Late/ }).first()).toBeVisible();
  release();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:late');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await expect(node(page, 'change:late')).toBeVisible();
});

test('una change con molti requisiti: la capability li raccoglie, la delta si apre leggibile (Requisiti 4, 22.4)', async ({
  page,
}) => {
  const requirements = Array.from(
    { length: 60 },
    (_, i) => `### Requirement: Rule ${i + 1}\nThe system SHALL follow rule ${i + 1}.\n`,
  );
  write({
    'openspec/changes/many-rules/proposal.md': '# Proposal: Many rules\n',
    'openspec/changes/many-rules/specs/rules/spec.md': `## ADDED Requirements\n\n${requirements.join('\n')}`,
  });
  await page.goto(`${URL}/?token=${TOKEN}`);
  // Il server deve aver visto i file nuovi (ADR-008): la change compare nell'elenco dei file.
  await expect(page.getByRole('treeitem', { name: /Many rules/ }).first()).toBeVisible();
  await open(page, 'change:many-rules');
  // Nella vista della change i requisiti sono rappresentati dalla loro capability, con il loro numero.
  await expect(node(page, 'cap:rules')).toBeInViewport();
  await expect(node(page, 'cap:rules#rule-1')).toHaveCount(0);
  await expect(graph(page)).toContainText('×60');
  // La vista della delta: i requisiti che aggiunge, da sinistra a destra con la change esterna; intera, una colonna di
  // 60 nodi sarebbe illeggibile, quindi si adatta alla larghezza e parte dall'alto.
  await open(page, 'doc:changes/many-rules/specs/rules/spec.md');
  await expect(graph(page)).toHaveAttribute('data-direction', 'right');
  await expect(node(page, 'change:many-rules')).toHaveAttribute('data-external', 'true');
  await expect(node(page, 'cap:rules#rule-1')).toBeInViewport();
  await expect(node(page, 'cap:rules#rule-60')).not.toBeInViewport();
  // Almeno alla scala che si legge (0,5: i nodi sono alti 50).
  expect((await node(page, 'cap:rules#rule-1').boundingBox())!.height).toBeGreaterThanOrEqual(25);
});
