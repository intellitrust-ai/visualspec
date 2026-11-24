// Il kit di lettura: le caselle da spuntare di un documento (`- [ ]`, `- [x]`), per l'avanzamento di un cambiamento
// (ADR-012 D2).

import type { Progress } from '../model/types';
import type { Parsed } from './parse';

const CHECKBOX = /^\[([ xX])\](?:\s|$)/;

/** Le caselle delle voci di elenco del documento, a qualunque livello: quante sono e quante sono spuntate. */
export function checkboxes(p: Parsed): Progress {
  let done = 0;
  let total = 0;
  p.tokens.forEach((t, i) => {
    if (t.type !== 'list_item_open') return;
    // Il primo testo della voce: `paragraph_open` (anche nascosto, in un elenco compatto) e il suo `inline`.
    const inline = p.tokens[i + 2];
    if (inline?.type !== 'inline') return;
    const m = CHECKBOX.exec(inline.content);
    if (!m) return;
    total++;
    if (m[1] !== ' ') done++;
  });
  return { done, total };
}
