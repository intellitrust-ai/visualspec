// Il kit di lettura: testo semplice di titoli e valori, comune a tutti i formati.

import type { Token } from 'markdown-it';
import { isLineBreakTag, withoutTags } from '../html';

/** Testo semplice di un token inline: testo e codice, senza formattazione. */
export function plainText(inline: Token | undefined): string {
  if (!inline?.children) return inline?.content ?? '';
  let out = '';
  for (const c of inline.children) {
    if (c.type === 'text' || c.type === 'code_inline') out += c.content;
    else if (c.type === 'softbreak' || c.type === 'hardbreak') out += ' ';
    else if (c.type === 'html_inline' && isLineBreakTag(c.content)) out += ' ';
  }
  return out.replace(/\s+/g, ' ').trim();
}

const LEADING_MARKERS = /^[\s\p{Extended_Pictographic}️‍]+/u;
const SEPARATOR = /^[^\p{L}\p{N}]*?[-–—.:]/u;

/**
 * Il titolo che segue il numero in un titolo di elemento: toglie emoji e marcatori, il separatore (format-archcentric.md,
 * sezione 2.3) e un eventuale punto finale.
 */
export function titleAfterNumber(rest: string): string {
  let t = rest;
  const sep = SEPARATOR.exec(t);
  if (sep) t = t.slice(sep[0].length);
  t = t.replace(LEADING_MARKERS, '').trim();
  return t.replace(/\.$/, '').trim();
}

/** Un titolo con un numero: il numero e il titolo che lo segue. */
export interface NumberedTitle {
  number: string;
  title: string;
}

/**
 * Il numero e il titolo di un titolo di elemento numerato, con l'espressione `re` che cattura il numero e il resto
 * del titolo. Dopo il numero ci vuole un separatore, uno spazio o niente: `D1x` non è un titolo di decisione.
 */
export function numberedTitle(re: RegExp, text: string): NumberedTitle | undefined {
  const m = re.exec(text.trim());
  if (!m) return undefined;
  const rest = m[2] ?? '';
  if (rest && !/^[\s\p{P}\p{S}]/u.test(rest)) return undefined;
  return { number: m[1]!, title: titleAfterNumber(rest) };
}

/** Testo di un valore senza formattazione markdown e senza i tag HTML ammessi (ADR-006 D6). */
export const plainValue = (v: string) => withoutTags(v).replace(/[*_`]/g, '').trim();
