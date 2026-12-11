// The reading kit: the checkboxes of a document (`- [ ]`, `- [x]`), for a change's progress (ADR-012 D2).

import type { Progress } from '../model/types';
import type { Parsed } from './parse';

const CHECKBOX = /^\[([ xX])\](?:\s|$)/;

/** The checkboxes of the document's list items, at any level: how many there are and how many are checked. */
export function checkboxes(p: Parsed): Progress {
  let done = 0;
  let total = 0;
  p.tokens.forEach((t, i) => {
    if (t.type !== 'list_item_open') return;
    // The item's first text: `paragraph_open` (hidden too, in a tight list) and its `inline`.
    const inline = p.tokens[i + 2];
    if (inline?.type !== 'inline') return;
    const m = CHECKBOX.exec(inline.content);
    if (!m) return;
    total++;
    if (m[1] !== ' ') done++;
  });
  return { done, total };
}
