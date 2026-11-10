// Esegue `ng` passando al client la chiave della licenza PrimeUI dalla variabile d'ambiente PRIMEUI_LICENSE
// (ADR-005 D4). Senza la variabile il client funziona, ma mostra l'avviso della licenza.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ng = createRequire(import.meta.url).resolve('@angular/cli/bin/ng.js');
const license = process.env.PRIMEUI_LICENSE ?? '';
const args = [
  ng,
  ...process.argv.slice(2),
  '--define',
  `PRIMEUI_LICENSE=${JSON.stringify(license)}`,
];
const { status } = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(status ?? 1);
