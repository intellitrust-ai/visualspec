// Avvia il server su una copia su disco del grafo sintetico del Requisito 16 (300 requisiti, 50 ADR), per la misura
// delle prestazioni della vista grafica (PLAN-1, tappa 4). La cartella è temporanea e si cancella all'uscita.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { syntheticProject } from '../packages/core/test/synthetic.ts';

const port = process.argv[2] ?? '4798';
const folder = mkdtempSync(join(tmpdir(), 'visualspec-sintetico-'));
for (const f of syntheticProject()) {
  mkdirSync(dirname(join(folder, f.path)), { recursive: true });
  writeFileSync(join(folder, f.path), f.text ?? '');
}
const server = spawn(
  process.execPath,
  ['packages/server/dist/visualspec.mjs', folder, '--port', port, '--no-open'],
  { stdio: 'inherit' },
);
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => {
  rmSync(folder, { recursive: true, force: true });
  process.exit(code ?? 0);
});
