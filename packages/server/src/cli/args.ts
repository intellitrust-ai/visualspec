import { parseArgs } from 'node:util';

/** Options of the `visualspec` command (ADR-002 D2 and D4, ADR-008 D1, ADR-009 D1). */
export interface Options {
  /** Project folder; if missing, the interface asks to choose it (ADR-002 D2). */
  folder: string | undefined;
  /** Port; 0 means a free port chosen by the system. */
  port: number;
  open: boolean;
  poll: boolean;
}

export type Command =
  | { kind: 'run'; options: Options }
  | { kind: 'help' }
  | { kind: 'version' }
  | { kind: 'error'; message: string };

export const USAGE = `Usage: visualspec [folder] [options]

Opens the requirements, ADRs and diagrams of the project folder in the browser.

Options:
  --port <number>  port to listen on (default: a free port)
  --no-open        does not open the browser, only prints the address
  --poll           watches files with periodic checks (network folders, containers)
  --version        prints the version
  --help           prints this help`;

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
  if (positionals.length > 1) return { kind: 'error', message: 'Give at most one folder.' };

  let port = 0;
  if (values.port !== undefined) {
    port = Number(values.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { kind: 'error', message: `Invalid port: ${values.port}` };
    }
  }
  return {
    kind: 'run',
    options: { folder: positionals[0], port, open: !values['no-open'], poll: values.poll },
  };
}

/** Minimum Node version (ADR-010 D4). */
export const MIN_NODE = [22, 22, 0] as const;

export function nodeVersionOk(version: string): boolean {
  const parts = version.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < MIN_NODE.length; i++) {
    const have = parts[i] ?? 0;
    if (have !== MIN_NODE[i]) return have > MIN_NODE[i]!;
  }
  return true;
}
