import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

/**
 * Avvia il server su una copia della cartella, così le prove che spostano o ingrandiscono le viste scrivono il layout
 * nella copia e non nel progetto (ADR-001). Uso: `node e2e/serve-copy.ts <cartella> <porta>`.
 */
const [source = 'spec', port = '4799'] = process.argv.slice(2);
const root = mkdtempSync(join(tmpdir(), 'visualspec-e2e-'));
// La copia è la cartella del progetto (ADR-001 D1), con i documenti al suo interno come nel formato senza `spec/`:
// i percorsi dei documenti restano quelli relativi a `spec/`. Prende il layout e le impostazioni del repository.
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
