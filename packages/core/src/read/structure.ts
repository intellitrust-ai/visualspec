import type { Token } from 'markdown-it';
import { readTag } from '../html';
import { createMarkdown, normalizeText } from '../markdown';
import { inlineReferences, type RefContext } from './references';
import { plainText } from './text';
import type { Attribute, RawReference } from './types';

const md = createMarkdown();

export interface Heading {
  /** Livello effettivo, dopo eventuali correzioni (un titolo di livello 1 in più conta come livello 2). */
  level: number;
  /** Riga da 0. */
  line: number;
  /** Indice del token `heading_open`. */
  index: number;
  text: string;
}

export interface Parsed {
  tokens: Token[];
  lines: string[];
  /** Titoli del documento, esclusi quelli dentro elenchi, citazioni e codice. */
  headings: Heading[];
  lineCount: number;
}

/** `env` passa a markdown-it lo stato della lettura, come i tag HTML aperti prima di un estratto (`HTML_ENV`). */
export function parseDocument(text: string, env: Record<string, unknown> = {}): Parsed {
  const normalized = normalizeText(text);
  const tokens = md.parse(normalized, env);
  const lines = normalized.split('\n');
  // Gli `inline` delle celle di tabella non hanno righe di origine: prendono quella della riga della tabella.
  let rowMap: [number, number] | null = null;
  for (const t of tokens) {
    if (t.type === 'tr_open') rowMap = t.map;
    else if (t.type === 'inline' && !t.map && rowMap) t.map = [rowMap[0], rowMap[1]];
  }
  const headings: Heading[] = [];
  tokens.forEach((t, index) => {
    if (t.type !== 'heading_open' || t.level !== 0 || !t.map) return;
    headings.push({
      level: Number(t.tag.slice(1)),
      line: t.map[0],
      index,
      text: plainText(tokens[index + 1]),
    });
  });
  return { tokens, lines, headings, lineCount: lines.length };
}

const ATTRIBUTE = /^\s{0,3}[-*+]\s+\*\*([^*]+?)\*\*\s*(.*)$/;

export interface AttributeBlock {
  attributes: Attribute[];
  /** Righe (da 0) occupate dagli attributi: i loro riferimenti sono attributi di relazione, non citazioni. */
  lines: Set<number>;
}

/**
 * Il blocco di attributi subito dopo il titolo che apre l'elemento (format.md, sezione 2.2). Ogni attributo è una voce
 * `- **Nome:** valore`; le righe rientrate di almeno due spazi lo continuano. Il blocco finisce alla prima riga che non
 * è né un attributo né una continuazione.
 */
export function attributeBlock(p: Parsed, heading: Heading, ctx: RefContext): AttributeBlock {
  const block: AttributeBlock = { attributes: [], lines: new Set() };
  if (heading.index < 0) return block; // elemento senza titolo
  const list = p.tokens[heading.index + 3];
  if (list?.type !== 'bullet_list_open' || list.level !== 0) return block;

  for (let i = heading.index + 4; i < p.tokens.length; i++) {
    const t = p.tokens[i]!;
    if (t.type === 'bullet_list_close' && t.level === 0) break;
    if (t.type !== 'list_item_open' || t.level !== 1 || !t.map) continue;
    const [start, end] = t.map;
    const m = ATTRIBUTE.exec(p.lines[start] ?? '');
    if (!m) break;
    // Solo `**Nome:** valore` (format.md, sezione 2.2): `**Nome**: testo` è un elenco con etichette, non un attributo.
    if (!m[1]!.trim().endsWith(':')) break;
    const name = m[1]!.trim().slice(0, -1).trim();
    let value = m[2]!;
    const attrLines = [start];
    let ended = false;
    for (let k = start + 1; k < end; k++) {
      const l = p.lines[k] ?? '';
      if (/^\s{2,}\S/.test(l)) {
        // Una voce di elenco annidata continua il valore: conta il suo testo, non il marcatore.
        value += ' ' + l.trim().replace(/^[-*+]\s+/, '');
        attrLines.push(k);
      } else {
        ended = l.trim() !== ''; // una riga non rientrata chiude il blocco
        break;
      }
    }
    attrLines.forEach((l) => block.lines.add(l));
    // I riferimenti di tutti i testi della voce, compresi quelli delle voci annidate, sulle righe dell'attributo.
    const lineSet = new Set(attrLines.map((l) => l + 1));
    const references: RawReference[] = [];
    for (let j = i + 1; j < p.tokens.length; j++) {
      const x = p.tokens[j]!;
      if (x.type === 'list_item_close' && x.level === t.level) break;
      if (x.type === 'inline') {
        references.push(...inlineReferences(x, ctx).filter((r) => lineSet.has(r.line)));
        // I commenti HTML non si vedono (ADR-006 D6): non fanno parte del valore.
        for (const c of x.children ?? []) {
          if (c.type === 'html_inline' && readTag(c.content)?.kind === 'comment') {
            value = withoutText(value, c.content);
          }
        }
      }
    }
    block.attributes.push({ name, value: value.trim(), line: start + 1, references });
    if (ended) break;
  }
  return block;
}

/** `text` senza la prima occorrenza di `part`; gli a capo e i rientri di `part` valgono come spazi qualsiasi. */
function withoutText(text: string, part: string): string {
  const pattern = part
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  return text.replace(new RegExp(pattern), '');
}

/**
 * Citazioni scritte tra le righe `[from, to)` (da 0): i riferimenti di tutti i testi, esclusi i titoli e le righe
 * indicate in `skip` (attributi). I riferimenti `Req-N.*` nel testo valgono come citazioni del solo `Req-N`.
 */
export function citations(
  p: Parsed,
  from: number,
  to: number,
  ctx: RefContext,
  skip: Set<number> = new Set(),
): RawReference[] {
  const refs: RawReference[] = [];
  for (let i = 0; i < p.tokens.length; i++) {
    const t = p.tokens[i]!;
    if (t.type !== 'inline' || !t.map || t.map[0] < from || t.map[0] >= to) continue;
    if (p.tokens[i - 1]?.type === 'heading_open') continue;
    for (const r of inlineReferences(t, ctx)) {
      if (!skip.has(r.line - 1)) refs.push({ ...r, subtree: false });
    }
  }
  return refs;
}

/** Testo delle righe `[from, to)` (da 0). */
export const linesText = (p: Parsed, from: number, to: number) =>
  p.lines.slice(from, to).join('\n').trim();

/** Riga (da 0) in cui finisce l'elemento aperto da `headings[i]`: il titolo successivo di livello pari o superiore. */
export function endOf(p: Parsed, headings: Heading[], i: number): number {
  const h = headings[i]!;
  for (let k = i + 1; k < headings.length; k++) {
    if (headings[k]!.level <= h.level) return headings[k]!.line;
  }
  return p.lineCount;
}
