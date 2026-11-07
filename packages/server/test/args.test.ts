import { describe, expect, it } from 'vitest';
import { nodeVersionOk, parseCommand } from '../src/cli/args';

describe('parseCommand', () => {
  it('senza argomenti usa una porta libera e apre il browser', () => {
    expect(parseCommand([])).toEqual({
      kind: 'run',
      options: { folder: undefined, port: 0, open: true, poll: false },
    });
  });

  it('legge cartella e opzioni', () => {
    expect(parseCommand(['spec', '--port', '4000', '--no-open', '--poll'])).toEqual({
      kind: 'run',
      options: { folder: 'spec', port: 4000, open: false, poll: true },
    });
  });

  it('riconosce --help e --version', () => {
    expect(parseCommand(['--help'])).toEqual({ kind: 'help' });
    expect(parseCommand(['--version'])).toEqual({ kind: 'version' });
  });

  it('rifiuta porte non valide, opzioni sconosciute e più cartelle', () => {
    for (const argv of [['--port', 'abc'], ['--port', '70000'], ['--boh'], ['a', 'b']]) {
      expect(parseCommand(argv).kind).toBe('error');
    }
  });
});

describe('nodeVersionOk', () => {
  it('richiede Node 22.22 o successivo', () => {
    expect(nodeVersionOk('v22.22.0')).toBe(true);
    expect(nodeVersionOk('v24.1.0')).toBe(true);
    expect(nodeVersionOk('v22.21.9')).toBe(false);
    expect(nodeVersionOk('v20.19.0')).toBe(false);
  });
});
