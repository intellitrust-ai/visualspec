// Il kit di lettura: il testo di un token inline e i riferimenti che contiene. Come riconoscere un identificatore o la
// destinazione di un link lo dice il formato (`LineScanner`); il resto è comune.

import type { Token } from 'markdown-it';
import { isLineBreakTag } from '../html';
import type { RawReference } from '../model/types';
import { fileLink } from './links';

/** Un identificatore trovato in un testo, con la sua posizione: serve anche a marcarlo nell'HTML (ADR-006 D1). */
export interface IdentifierMatch {
  index: number;
  length: number;
  target: string;
  /** Il riferimento comprende l'elemento e quelli che contiene (`Req-N.*`, format-archcentric.md, sezione 6.3). */
  subtree: boolean;
}

/**
 * Come un formato riconosce i riferimenti in un punto di un documento (ADR-015 D4): gli identificatori in un testo
 * semplice e la destinazione di un link. La lettura e l'HTML della vista documento usano lo stesso.
 */
export interface LineScanner {
  identifiers(text: string): IdentifierMatch[];
  link(href: string): string | undefined;
  /**
   * Il percorso del documento, relativo al progetto. Se c'è, un link relativo a un file markdown che `link` non
   * riconosce resta un riferimento per percorso (`byPath`), che la risoluzione affida al formato che rivendica il
   * file (ADR-012 D5).
   */
  path?: string;
}

/**
 * Un tratto di testo continuo di un token inline, come lo legge la ricerca degli identificatori. Il testo continua
 * attraverso gli a capo e la formattazione (enfasi, grassetto): così `ADR-004` a fine riga seguito da `D3` all'inizio
 * della successiva, o `ADR-004 **D3**`, è un unico riferimento. Il codice inline, le immagini e i link lo interrompono.
 */
export interface TextRun {
  text: string;
  /** I figli dell'inline che compongono il tratto, nell'ordine, con la posizione e la lunghezza nel testo. */
  pieces: { child: number; at: number; length: number }[];
  /** Riga (da 1) delle posizioni del testo: ogni voce vale dalla posizione `at` in poi. */
  breaks: { at: number; line: number }[];
}

/** Il contributo di un figlio al testo del tratto: `undefined` se il figlio interrompe il tratto. */
function contribution(c: Token): string | undefined {
  if (c.type === 'text') return c.content;
  if (c.type === 'softbreak' || c.type === 'hardbreak') return ' ';
  // Un `<br>` separa le parole come un a capo; gli altri tag HTML ammessi sono formattazione (ADR-006 D6).
  if (c.type === 'html_inline') return isLineBreakTag(c.content) ? ' ' : '';
  // In `Req-1.*, Req-2.*` markdown-it legge i due `*` come enfasi: il carattere torna nel testo, così il
  // sottoalbero si riconosce come è scritto (format-archcentric.md, sezione 6.3).
  if ((c.type === 'em_open' || c.type === 'em_close') && c.markup === '*') return '*';
  if (
    c.type === 'code_inline' ||
    c.type === 'image' ||
    c.type === 'link_open' ||
    c.type === 'link_close'
  ) {
    return undefined;
  }
  return ''; // altra formattazione: non interrompe il testo
}

/**
 * I tratti di testo e i link di un token inline. È l'unica lettura del testo inline: la usano sia la lettura dei
 * riferimenti sia il rendering HTML, così il documento mostra come riferimento ciò che la lettura ha registrato
 * (ADR-006 D1). Il testo dei link non è interpretato (format-archcentric.md, sezione 6.1).
 */
export function inlineRuns(inline: Token): {
  runs: TextRun[];
  links: { child: number; line: number }[];
} {
  const runs: TextRun[] = [];
  const links: { child: number; line: number }[] = [];
  let line = (inline.map?.[0] ?? 0) + 1;
  let run: TextRun = { text: '', pieces: [], breaks: [{ at: 0, line }] };
  let inLink = 0;
  const flush = () => {
    if (run.pieces.length) runs.push(run);
    run = { text: '', pieces: [], breaks: [{ at: 0, line }] };
  };
  (inline.children ?? []).forEach((c, child) => {
    const isBreak = c.type === 'softbreak' || c.type === 'hardbreak';
    // Un tag o un commento HTML può andare a capo (`<!-- nota⏎altro -->`): le righe che occupa contano.
    const htmlLines = c.type === 'html_inline' ? c.content.split('\n').length - 1 : 0;
    if (inLink) {
      line += htmlLines;
      if (isBreak) line++;
      else if (c.type === 'link_open') inLink++;
      else if (c.type === 'link_close' && --inLink === 0) flush();
      return;
    }
    const text = contribution(c);
    if (text === undefined) {
      flush();
      if (c.type === 'link_open') {
        links.push({ child, line });
        inLink++;
      }
      return;
    }
    run.pieces.push({ child, at: run.text.length, length: text.length });
    run.text += text;
    if (isBreak || htmlLines) {
      line += isBreak ? 1 : htmlLines;
      run.breaks.push({ at: run.text.length, line });
    }
  });
  flush();
  return { runs, links };
}

/**
 * Riferimenti in un token inline: link (solo la destinazione) e identificatori nei testi. Il codice inline e il testo
 * dei link non sono interpretati (format-archcentric.md, sezioni 2.1 e 6.1).
 */
export function inlineReferences(inline: Token, scan: LineScanner): RawReference[] {
  const children = inline.children ?? [];
  const { runs, links } = inlineRuns(inline);
  const refs: { child: number; ref: RawReference }[] = [];
  for (const l of links) {
    const href = String(children[l.child]!.attrGet('href') ?? '');
    const target = scan.link(href);
    const ref: RawReference = { form: 'link', target: '', subtree: false, line: l.line };
    if (target) refs.push({ child: l.child, ref: { ...ref, target } });
    else {
      const file = scan.path === undefined ? undefined : fileLink(scan.path, href);
      if (file) refs.push({ child: l.child, ref: { ...ref, target: file, byPath: true } });
    }
  }
  for (const r of runs) {
    const lineOf = (i: number) => r.breaks.filter((x) => x.at <= i).pop()!.line;
    for (const m of scan.identifiers(r.text)) {
      const ref: RawReference = {
        form: 'text',
        target: m.target,
        subtree: m.subtree,
        line: lineOf(m.index),
      };
      refs.push({ child: r.pieces[0]!.child, ref });
    }
  }
  // Nell'ordine del testo: i link e i tratti si alternano.
  return refs.sort((a, b) => a.child - b.child).map((r) => r.ref);
}
