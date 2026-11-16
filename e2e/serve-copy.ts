import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

/**
 * Avvia il server su una copia della cartella, così le prove che spostano o ingrandiscono le viste scrivono il layout
 * nella copia e non nel progetto (ADR-001). Uso: `node e2e/serve-copy.ts <cartella> <porta>`.
 */
const [source = 'spec', port = '4799'] = process.argv.slice(2);
const root = mkdtempSync(join(tmpdir(), 'visualspec-e2e-'));
const folder = join(root, basename(source));
cpSync(source, folder, { recursive: true });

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
