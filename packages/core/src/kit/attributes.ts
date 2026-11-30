// Il kit di lettura: il blocco di attributi di un elemento e le citazioni nel suo testo (format-archcentric.md, sezioni 2.2 e
// 6.2). Quali testi sono riferimenti lo decide il formato, con il suo `LineScanner`.

import { readTag } from '../html';
import type { Attribute, RawReference } from '../model/types';
import { inlineReferences, type LineScanner } from './inline';
import type { Heading, Parsed } from './parse';

const ATTRIBUTE = /^\s{0,3}[-*+]\s+\*\*([^*]+?)\*\*\s*(.*)$/;

export interface AttributeBlock {
  attributes: Attribute[];
  /** Righe (da 0) occupate dagli attributi: i loro riferimenti sono attributi di relazione, non citazioni. */
  lines: Set<number>;
}

/**
 * Il blocco di attributi subito dopo il titolo che apre l'elemento (format-archcentric.md, sezione 2.2). Ogni attributo è una voce
 * `- **Nome:** valore`; le righe rientrate di almeno due spazi lo continuano. Il blocco finisce alla prima riga che non
 * è né un attributo né una continuazione.
 */
export function attributeBlock(p: Parsed, heading: Heading, scan: LineScanner): AttributeBlock {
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
    // Solo `**Nome:** valore` (format-archcentric.md, sezione 2.2): `**Nome**: testo` è un elenco con etichette, non un attributo.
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
        references.push(...inlineReferences(x, scan).filter((r) => lineSet.has(r.line)));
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
  scan: LineScanner,
  skip: Set<number> = new Set(),
): RawReference[] {
  const refs: RawReference[] = [];
  for (let i = 0; i < p.tokens.length; i++) {
    const t = p.tokens[i]!;
    if (t.type !== 'inline' || !t.map || t.map[0] < from || t.map[0] >= to) continue;
    if (p.tokens[i - 1]?.type === 'heading_open') continue;
    for (const r of inlineReferences(t, scan)) {
      if (!skip.has(r.line - 1)) refs.push({ ...r, subtree: false });
    }
  }
  return refs;
}
