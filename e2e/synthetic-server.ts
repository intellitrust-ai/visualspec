// Starts the server on a copy on disk of the synthetic graph of Requirement 16 (300 requirements, 50 ADRs), for the
// performance measure of the graph view (PLAN-1, stage 4). The folder is temporary and is deleted on exit.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { syntheticProject } from '../packages/core/test/synthetic.ts';

const port = process.argv[2] ?? '4798';
const folder = mkdtempSync(join(tmpdir(), 'visualspec-synthetic-'));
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
