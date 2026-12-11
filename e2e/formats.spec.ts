import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// The project's format (PLAN-3, stage 2; Requirement 20.3; ADR-012 D4): an OpenSpec project to which
// architecture-centric requirements are added, and an ambiguous project. Every test has its own folder and server.
const TOKEN = 'token-formats';
const PORT = 4793;
const URL = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | undefined;
let folder: string;
const settingsFile = () => join(folder, 'visualspec.settings');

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

/** A temporary folder with the given files. */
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

test.describe('an OpenSpec project', () => {
  test.beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'visualspec-openspec-'));
    write({ 'openspec/specs/auth/spec.md': SPEC, 'spec/note.md': '# Note\n' });
    await start();
  });

  test('opens without questions, with its format and only the openspec/ folder', async ({
    page,
  }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'dir:specs');
    await expect(page.getByTestId('active-formats')).toHaveText(/^\s*Format: OpenSpec\s*$/);
    // The root of the list is the format folder: spec/ is not shown.
    await expect(entry(page, 'specs')).toBeVisible();
    await expect(entry(page, 'note.md')).toHaveCount(0);
    // With a single format the detail does not name the format.
    await node(page, 'cap:auth').click();
    await expect(page.getByTestId('detail')).not.toContainText('OpenSpec');
    expect(existsSync(settingsFile())).toBe(false);
  });

  test('a format that appears while the project is open is reported, and the warning leads to the choice', async ({
    page,
  }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'dir:specs');
    write({ 'spec/requirements/REQ-1-accesso.md': REQ });
    const warnings = page.getByRole('button', { name: /warning/ });
    await warnings.click();
    const warning = page
      .getByTestId('warnings')
      .getByRole('button', { name: /OpenSpec stays in use/ });
    await expect(warning).toContainText('recognised by architecture-centric, OpenSpec');
    await warning.click();
    const chooser = page.getByTestId('formats');
    await expect(chooser).toContainText('(in use)');
    await expect(chooser.getByLabel('OpenSpec')).toBeChecked();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await ready(page, 'dir:specs');
  });
});

test.describe('an ambiguous project', () => {
  test.beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'visualspec-ambiguous-'));
    write({
      'openspec/specs/auth/spec.md': SPEC,
      'spec/requirements/REQ-1-accesso.md': REQ,
      'spec/decisions/ADR-001-sessioni.md': ADR,
    });
    await start();
  });

  test('asks for the format, saves the choice and does not ask again on reopening', async ({
    page,
  }) => {
    await page.goto(`${URL}/?token=${TOKEN}`);
    const chooser = page.getByTestId('formats');
    await expect(chooser).toContainText('Choose which one to use');
    await expect(tree(page)).toHaveCount(0);
    expect(existsSync(settingsFile())).toBe(false);
    await chooser.getByLabel('OpenSpec').check();
    await chooser.getByRole('button', { name: 'Use this format' }).click();
    await ready(page, 'dir:specs');
    expect(JSON.parse(readFileSync(settingsFile(), 'utf8'))).toEqual({ format: 'openspec' });

    await stop();
    await start();
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'dir:specs');
    await expect(page.getByTestId('formats')).toHaveCount(0);

    // From the header command one switches to the architecture-centric format.
    await page.getByTestId('active-formats').click();
    await page.getByTestId('formats').getByLabel('architecture-centric').check();
    await page.getByRole('button', { name: 'Use this format' }).click();
    await ready(page, 'dir:requirements');
    await expect(page.getByTestId('active-formats')).toHaveText(
      /^\s*Format: architecture-centric\s*$/,
    );
    expect(JSON.parse(readFileSync(settingsFile(), 'utf8'))).toEqual({
      format: 'architecture-centric',
    });
  });

  test('hand-written settings apply; invalid ones are reported and the format is chosen again', async ({
    page,
  }) => {
    await stop();
    write({ 'visualspec.settings': '{ "format": "openspec" }' });
    await start();
    await page.goto(`${URL}/?token=${TOKEN}`);
    await ready(page, 'dir:specs');
    // Changed while the project is open, they apply at once.
    writeFileSync(settingsFile(), '{ "format": "architecture-centric" }');
    await expect(page.getByTestId('active-formats')).toHaveText(
      /^\s*Format: architecture-centric\s*$/,
    );
    await ready(page, 'dir:requirements');

    // An unknown format does not apply: detection is ambiguous again, and the user is asked again.
    writeFileSync(settingsFile(), '{ "format": "madr" }');
    await expect(page.getByTestId('formats')).toContainText('Choose which one to use');
    await page.getByTestId('formats').getByLabel('architecture-centric').check();
    await page.getByRole('button', { name: 'Use this format' }).click();
    await ready(page, 'dir:requirements');

    // The form with one format per category does not apply, nor does a file that is not JSON.
    writeFileSync(settingsFile(), '{ "formats": { "specifications": "architecture-centric" } }');
    await expect(page.getByTestId('formats')).toContainText('Choose which one to use');
    await page.getByTestId('formats').getByLabel('OpenSpec').check();
    await page.getByRole('button', { name: 'Use this format' }).click();
    await ready(page, 'dir:specs');
    writeFileSync(settingsFile(), '{ "format": "openspec" ');
    await expect(page.getByTestId('formats')).toContainText('Choose which one to use');
  });
});
