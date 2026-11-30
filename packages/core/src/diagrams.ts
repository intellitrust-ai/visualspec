import type { DiagramBlock } from '@visualspec/protocol';
import type { Token } from 'markdown-it';
import { createMarkdown, normalizeText } from './markdown';

/** Un blocco di diagramma con le righe che occupa nel file, per la scrittura (ADR-004 D3). */
export interface LocatedDiagramBlock extends DiagramBlock {
  /** Prima riga del blocco (quella con ```` ``` ````), da 0. */
  startLine: number;
  /** Riga successiva all'ultima del blocco, da 0. */
  endLine: number;
}

const md = createMarkdown();

/** Un token è un blocco di diagramma: un blocco delimitato con info string `mermaid` (format-archcentric.md, sezione 2.1). */
export const isDiagramFence = (token: Token): boolean =>
  token.type === 'fence' && token.info.trim().split(/\s+/)[0] === 'mermaid' && !!token.map;

/**
 * I blocchi di diagramma di un documento: i blocchi di codice delimitati con info string `mermaid`, numerati
 * nell'ordine del documento (format-archcentric.md, sezione 2.1; ADR-006 D1). È l'unica funzione che li numera.
 */
export function findDiagramBlocks(text: string): LocatedDiagramBlock[] {
  const blocks: LocatedDiagramBlock[] = [];
  for (const token of md.parse(normalizeText(text), {})) {
    if (!isDiagramFence(token)) continue;
    blocks.push({
      index: blocks.length,
      code: token.content,
      startLine: token.map![0],
      endLine: token.map![1],
    });
  }
  return blocks;
}

/** Perché un blocco non si può scrivere (ADR-004 D3). */
export type BlockConflict =
  /** Il documento non ha più un blocco con quel numero. */
  | 'missing'
  /** Il blocco non ha più il testo di partenza: qualcun altro l'ha cambiato. */
  | 'changed'
  /** Il testo nuovo non resterebbe un blocco solo (es. contiene la riga di chiusura del blocco). */
  | 'invalid';

/**
 * Sostituisce il contenuto del blocco di diagramma `index` (ADR-004 D3), se ha ancora il testo `base`. Il resto del
 * documento resta identico byte per byte, fine riga compresi; le righe nuove usano il fine riga del blocco e il suo
 * prefisso (il rientro dentro un elenco, `>` in una citazione).
 */
export function replaceDiagramBlock(
  text: string,
  index: number,
  base: string,
  next: string,
): { text: string } | { conflict: BlockConflict } {
  const block = findDiagramBlocks(text)[index];
  if (!block) return { conflict: 'missing' };
  if (block.code !== normalizeText(base)) return { conflict: 'changed' };

  const lines = rawLines(text);
  const old = block.code === '' ? [] : block.code.replace(/\n$/, '').split('\n');
  const first = block.startLine + 1;
  const opening = lines[block.startLine]!;
  const eol = /\r\n$/.test(opening) ? '\r\n' : /\r$/.test(opening) ? '\r' : '\n';
  const prefix = contentPrefix(lines, first, old, opening);
  const body = normalizeText(next);
  const fresh = body === '' ? [] : body.replace(/\n$/, '').split('\n');
  // L'ultima riga del blocco senza fine riga (blocco aperto alla fine del file) resta senza.
  const lastOld = lines[first + old.length - 1];
  const keepsEnd = old.length === 0 || /[\r\n]$/.test(lastOld ?? '\n');
  const written = fresh
    .map((line, i) => {
      const end = i < fresh.length - 1 || keepsEnd ? eol : '';
      return (line === '' ? prefix.trimEnd() : prefix + line) + end;
    })
    .join('');
  const result =
    lines.slice(0, first).join('') + written + lines.slice(first + old.length).join('');

  // Il testo nuovo deve restare quel blocco: una riga ``` dentro lo chiuderebbe prima.
  const check = findDiagramBlocks(result);
  const expected = fresh.length ? fresh.join('\n') + '\n' : '';
  if (check.length !== findDiagramBlocks(text).length || check[index]?.code !== expected)
    return { conflict: 'invalid' };
  return { text: result };
}

/** Le righe del testo con il loro fine riga, così che unirle ridia il testo identico. */
function rawLines(text: string): string[] {
  const lines = text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) ?? [];
  return lines;
}

/**
 * Il prefisso delle righe del blocco: quello della prima riga di contenuto, oppure, per un blocco vuoto, quello della
 * riga di apertura con il segno dell'elenco al posto degli spazi.
 */
function contentPrefix(lines: string[], first: number, old: string[], opening: string): string {
  for (let i = 0; i < old.length; i++) {
    const raw = (lines[first + i] ?? '').replace(/\r?\n$|\r$/, '');
    if (old[i] !== '' && raw.endsWith(old[i]!)) return raw.slice(0, raw.length - old[i]!.length);
  }
  const before = /^(.*?)(?:`{3,}|~{3,})/.exec(opening.replace(/^\uFEFF/, ''))?.[1] ?? '';
  return before.replace(/[-*+]|\d+[.)]/g, (m) => ' '.repeat(m.length));
}
