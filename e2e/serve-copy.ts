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
const folder = join(root, basename(source));
cpSync(source, folder, { recursive: true });

// Layout e impostazioni stanno nella cartella del progetto (ADR-001 D1): se la cartella copiata è dentro un
// repository, vanno dove la copia, che non ne ha uno, li cerca: nella cartella che la contiene se è `spec/` o
// `openspec/`, altrimenti nella copia stessa.
for (let dir = realpathSync(source); dirname(dir) !== dir; dir = dirname(dir)) {
  if (!existsSync(join(dir, '.git'))) continue;
  for (const name of ['visualspec.layout', 'visualspec.settings']) {
    const home = ['spec', 'openspec'].includes(basename(folder)) ? root : folder;
    if (existsSync(join(dir, name))) cpSync(join(dir, name), join(home, name));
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
