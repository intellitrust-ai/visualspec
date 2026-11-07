import { parseArgs } from 'node:util';

/** Opzioni del comando `visualspec` (ADR-002 D2 e D4, ADR-008 D1, ADR-009 D1). */
export interface Options {
  /** Cartella del progetto; se manca, l'interfaccia chiede di sceglierla (ADR-002 D2). */
  folder: string | undefined;
  /** Porta; 0 indica una porta libera scelta dal sistema. */
  port: number;
  open: boolean;
  poll: boolean;
}

export type Command =
  | { kind: 'run'; options: Options }
  | { kind: 'help' }
  | { kind: 'version' }
  | { kind: 'error'; message: string };

export const USAGE = `Uso: visualspec [cartella] [opzioni]

Apre nel browser i requisiti, gli ADR e i diagrammi della cartella del progetto.

Opzioni:
  --port <numero>  porta su cui ascoltare (predefinita: una porta libera)
  --no-open        non apre il browser, stampa solo l'indirizzo
  --poll           osserva i file con controlli periodici (cartelle di rete, container)
  --version        stampa la versione
  --help           stampa questo aiuto`;

export function parseCommand(argv: string[]): Command {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        port: { type: 'string' },
        'no-open': { type: 'boolean', default: false },
        poll: { type: 'boolean', default: false },
        version: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (err) {
    return { kind: 'error', message: (err as Error).message };
  }
  const { values, positionals } = parsed;
  if (values.help) return { kind: 'help' };
  if (values.version) return { kind: 'version' };
  if (positionals.length > 1) return { kind: 'error', message: 'Indicare al più una cartella.' };

  let port = 0;
  if (values.port !== undefined) {
    port = Number(values.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { kind: 'error', message: `Porta non valida: ${values.port}` };
    }
  }
  return {
    kind: 'run',
    options: { folder: positionals[0], port, open: !values['no-open'], poll: values.poll },
  };
}

/** Versione minima di Node (ADR-010 D4). */
export const MIN_NODE = [22, 22, 0] as const;

export function nodeVersionOk(version: string): boolean {
  const parts = version.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < MIN_NODE.length; i++) {
    const have = parts[i] ?? 0;
    if (have !== MIN_NODE[i]) return have > MIN_NODE[i]!;
  }
  return true;
}
