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

/** Un token è un blocco di diagramma: un blocco delimitato con info string `mermaid` (format.md, sezione 2.1). */
export const isDiagramFence = (token: Token): boolean =>
  token.type === 'fence' && token.info.trim().split(/\s+/)[0] === 'mermaid' && !!token.map;

/**
 * I blocchi di diagramma di un documento: i blocchi di codice delimitati con info string `mermaid`, numerati
 * nell'ordine del documento (format.md, sezione 2.1; ADR-006 D1). È l'unica funzione che li numera.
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
