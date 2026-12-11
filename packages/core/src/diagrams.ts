import type { DiagramBlock } from '@visualspec/protocol';
import type { Token } from 'markdown-it';
import { createMarkdown, normalizeText } from './markdown';

/** A diagram block with the lines it takes in the file, for writing (ADR-004 D3). */
export interface LocatedDiagramBlock extends DiagramBlock {
  /** First line of the block (the one with ```` ``` ````), from 0. */
  startLine: number;
  /** Line after the block's last, from 0. */
  endLine: number;
}

const md = createMarkdown();

/** A token is a diagram block: a fenced block with info string `mermaid` (format-archcentric.md, section 2.1). */
export const isDiagramFence = (token: Token): boolean =>
  token.type === 'fence' && token.info.trim().split(/\s+/)[0] === 'mermaid' && !!token.map;

/**
 * The diagram blocks of a document: the fenced code blocks with info string `mermaid`, numbered in document order
 * (format-archcentric.md, section 2.1; ADR-006 D1). It is the only function that numbers them.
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

/** Why a block cannot be written (ADR-004 D3). */
export type BlockConflict =
  /** The document no longer has a block with that number. */
  | 'missing'
  /** The block no longer has its base text: someone else changed it. */
  | 'changed'
  /** The new text would not stay a single block (e.g. it holds the block's closing line). */
  | 'invalid';

/**
 * Replaces the content of diagram block `index` (ADR-004 D3), if it still has the text `base`. The rest of the
 * document stays identical byte for byte, line endings included; new lines use the block's line ending and its
 * prefix (the indentation inside a list, `>` in a quote).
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
  // The block's last line without a line ending (a block left open at the end of the file) stays without one.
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

  // The new text must stay that block: a ``` line inside would close it earlier.
  const check = findDiagramBlocks(result);
  const expected = fresh.length ? fresh.join('\n') + '\n' : '';
  if (check.length !== findDiagramBlocks(text).length || check[index]?.code !== expected)
    return { conflict: 'invalid' };
  return { text: result };
}

/** The lines of the text with their line endings, so that joining them gives back the identical text. */
function rawLines(text: string): string[] {
  const lines = text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) ?? [];
  return lines;
}

/**
 * The prefix of the block's lines: that of the first content line, or, for an empty block, that of the opening line
 * with the list marker replaced by spaces.
 */
function contentPrefix(lines: string[], first: number, old: string[], opening: string): string {
  for (let i = 0; i < old.length; i++) {
    const raw = (lines[first + i] ?? '').replace(/\r?\n$|\r$/, '');
    if (old[i] !== '' && raw.endsWith(old[i]!)) return raw.slice(0, raw.length - old[i]!.length);
  }
  const before = /^(.*?)(?:`{3,}|~{3,})/.exec(opening.replace(/^\uFEFF/, ''))?.[1] ?? '';
  return before.replace(/[-*+]|\d+[.)]/g, (m) => ' '.repeat(m.length));
}
