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

// The OpenSpec format (PLAN-2, stage 5; Requirement 22; ADR-014) on the example project of the core tests, copied to a
// temporary folder: every test has its own copy and its own server.
const TOKEN = 'token-openspec';
const PORT = 4792;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
/** Without `spec/` the spec folder is the project, and the layout is there (format-archcentric.md, section 1). */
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
    server!.once('exit', (code) => fail(new Error(`The server exited: ${code}`)));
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

test('opens as OpenSpec, with the capability and change views and the names instead of the identifiers', async ({
  page,
}) => {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await expect(graph(page)).toHaveAttribute('data-view', 'dir:specs');
  // At the top the overview, then the folders: specs/ and changes/ open their view, a change its own.
  await expect(entry(page, 'Overview')).toBeVisible();
  for (const key of ['dir:specs', 'dir:changes', 'dir:changes/add-2fa'])
    await expect(page.locator(`[data-key="${key}"]`)).toBeVisible();
  await expect(page.locator('[data-key="dir:changes/add-2fa"]')).toContainText('in progress');
  await expect(node(page, 'cap:auth/user-auth#user-login')).toContainText('User login');
  await expect(node(page, 'cap:auth/user-auth#user-login')).not.toContainText('cap:');

  // The view of a change: the decisions and the capabilities it touches, with the operation on the link.
  await open(page, 'change:add-2fa');
  await expect(node(page, 'change:add-2fa')).toContainText('2 decisions');
  await expect(node(page, 'change:add-2fa')).toContainText('in progress');
  // The task progress, beside the number of decisions (Requirement 3.1).
  await expect(node(page, 'change:add-2fa')).toContainText('2 of 4 done');
  await expect(node(page, 'cap:notifications')).toBeAttached();
  await expect(node(page, 'cap:notifications#login-alert')).toHaveCount(0);
  await expect(graph(page)).toContainText('Adds');
  await expect(graph(page)).toContainText('Modifies');
  // Left to right, like an ADR view: the decisions stand to the right of the change.
  expect((await position(page, 'change:add-2fa/D1')).x).toBeGreaterThan(
    (await position(page, 'change:add-2fa')).x,
  );

  // From the capability the delta's view opens, with the requirements it touches and the change external; for the
  // modified requirement the detail shows the proposed text beside the current one.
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
  await expect(detail.getByTestId('proposed')).toContainText('Text proposed by add-2fa');
  await expect(detail.locator('.proposed')).toContainText('followed by a one-time code');
  await expect(detail).toContainText('Capability');
});

test('the files of a change: proposal and tasks as text, the design with only the decisions (ADR-012 D5)', async ({
  page,
}) => {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  const tree = page.getByRole('tree', { name: 'Project files' });
  const selected = tree.locator('[role=treeitem][aria-selected=true] > div > .entry');
  const file = (name: string) => `file:openspec/changes/add-2fa/${name}`;

  // The proposal and the tasks open as text; the switch leads to the change's graph.
  for (const name of ['tasks.md', 'proposal.md']) {
    await tree.locator(`[data-key="${file(name)}"]`).click();
    await expect(page).toHaveURL(/mode=document/);
    await expect(page).toHaveURL(new RegExp(`doc=openspec%2Fchanges%2Fadd-2fa%2F${name}`));
    await expect(selected).toHaveAttribute('data-key', file(name));
  }
  await page.getByText('Graph', { exact: true }).click();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:add-2fa');
  await expect(node(page, 'cap:auth/user-auth')).toBeAttached();

  // The design: the change and its decisions, without the capabilities the change touches.
  await tree.locator(`[data-key="${file('design.md')}"]`).click();
  await expect(graph(page)).toHaveAttribute('data-view', 'doc:changes/add-2fa/design.md');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await expect(node(page, 'change:add-2fa/D1')).toBeVisible();
  await expect(node(page, 'change:add-2fa')).toBeVisible();
  await expect(node(page, 'cap:auth/user-auth')).toHaveCount(0);
  await expect(selected).toHaveAttribute('data-key', file('design.md'));
  // The switch opens design.md, the file we came from, not the change's proposal.
  await page.getByText('Document', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page).toHaveURL(/doc=openspec%2Fchanges%2Fadd-2fa%2Fdesign\.md/);
});

test('a change without proposal.md: the switch opens its first document, and from one of its files goes back to that file', async ({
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
  const tree = page.getByRole('tree', { name: 'Project files' });
  const folderEntry = tree.locator('[data-key="dir:changes/no-proposal"]');
  await expect(folderEntry).toBeVisible();
  // From the folder: the switch is there, and opens the change's first document.
  await folderEntry.click();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:no-proposal');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await page.getByText('Document', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page).toHaveURL(doc('design.md'));

  // From the tasks: the change's graph, and the tasks again.
  write({ [`${path}/tasks.md`]: '- [x] Done\n- [ ] To do\n' });
  await tree.locator(`[data-key="file:${path}/tasks.md"]`).click();
  await expect(page).toHaveURL(doc('tasks.md'));
  await page.getByText('Graph', { exact: true }).click();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:no-proposal');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await page.getByText('Document', { exact: true }).click();
  await expect(page).toHaveURL(/mode=document/);
  await expect(page).toHaveURL(doc('tasks.md'));
});

test('archiving a change does not move the nodes and does not rewrite the layout (Requirement 22.5)', async ({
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

  // Archiving: the change goes to the archive and its deltas are applied to the specs.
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
  // Archived deltas link nothing: the external requirements leave the view.
  await expect(node(page, 'cap:notifications#login-alert')).toHaveCount(0);
  await open(page, 'cap:auth/user-auth');
  expect(await position(page, 'cap:auth/user-auth#two-factor-login')).toEqual(added);
  await node(page, 'cap:auth/user-auth#two-factor-login').click();
  // The status with OpenSpec's name (ADR-014 D6): the requirement, now in the spec, is current.
  await expect(page.getByTestId('detail')).toContainText('current');
  expect(layout()).toBe(saved);
});

test('a view created on disk while its request is in flight opens, without going back to the initial view (ADR-008 D4)', async ({
  page,
}) => {
  await page.goto(`${URL}/?token=${TOKEN}`);
  await expect(graph(page)).toHaveAttribute('data-view', 'dir:specs');
  // The first request of the view has the earlier answer (404), but it arrives after the change notice.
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
  // The notice arrived: the file list is already the new one.
  // The change's folder and its proposal.
  await expect(page.getByRole('treeitem', { name: /Late/ }).first()).toBeVisible();
  release();
  await expect(graph(page)).toHaveAttribute('data-view', 'change:late');
  await expect(graph(page)).toHaveAttribute('data-ready', 'true');
  await expect(node(page, 'change:late')).toBeVisible();
});

test('a change with many requirements: the capability gathers them, the delta opens readable (Requirements 4, 22.4)', async ({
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
  // The server must have seen the new files (ADR-008): the change appears in the file list.
  await expect(page.getByRole('treeitem', { name: /Many rules/ }).first()).toBeVisible();
  await open(page, 'change:many-rules');
  // In the change's view the requirements are represented by their capability, with their number.
  await expect(node(page, 'cap:rules')).toBeInViewport();
  await expect(node(page, 'cap:rules#rule-1')).toHaveCount(0);
  await expect(graph(page)).toContainText('×60');
  // The delta's view: the requirements it adds, left to right with the change external; whole, a column of 60 nodes
  // would be unreadable, so it is fitted to the width and starts from the top.
  await open(page, 'doc:changes/many-rules/specs/rules/spec.md');
  await expect(graph(page)).toHaveAttribute('data-direction', 'right');
  await expect(node(page, 'change:many-rules')).toHaveAttribute('data-external', 'true');
  await expect(node(page, 'cap:rules#rule-1')).toBeInViewport();
  await expect(node(page, 'cap:rules#rule-60')).not.toBeInViewport();
  // At least at the readable scale (0.5: the nodes are 50 high).
  expect((await node(page, 'cap:rules#rule-1').boundingBox())!.height).toBeGreaterThanOrEqual(25);
});
