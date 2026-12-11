import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

/**
 * Starts the server on a copy of the folder, so the tests that move or zoom the views write the layout in the copy
 * and not in the project (ADR-001). Usage: `node e2e/serve-copy.ts <folder> <port>`.
 */
const [source = 'spec', port = '4799'] = process.argv.slice(2);
const root = mkdtempSync(join(tmpdir(), 'visualspec-e2e-'));
// The copy is the project folder (ADR-001 D1), with the documents inside it as in the format without `spec/`: the
// document paths stay those relative to `spec/`. It takes the repository's layout and settings.
const name = ['spec', 'openspec'].includes(basename(source)) ? 'visualspec-e2e' : basename(source);
const folder = join(root, name);
cpSync(source, folder, { recursive: true });
for (let dir = realpathSync(source); dirname(dir) !== dir; dir = dirname(dir)) {
  if (!existsSync(join(dir, '.git'))) continue;
  for (const file of ['visualspec.layout', 'visualspec.settings']) {
    if (existsSync(join(dir, file))) cpSync(join(dir, file), join(folder, file));
  }
  break;
}

const server = spawn(
  process.execPath,
  ['packages/server/dist/visualspec.mjs', folder, '--port', port, '--no-open'],
  { stdio: 'inherit' },
);
const stop = () => server.kill('SIGINT');
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => {
  rmSync(root, { recursive: true, force: true });
  process.exit(code ?? 0);
});
