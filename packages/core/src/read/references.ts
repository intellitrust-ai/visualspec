import type { Token } from 'markdown-it';
import { isLineBreakTag } from '../html';
import { ADR_FOLDERS, isIn } from './discover';
import { adrId, decisionId, parseNumber, planId, reqId } from './ids';
import type { RawReference } from './types';

/** Dove si trova il testo: serve a risolvere `Dn` e i link con la sola ancora (format.md, sezioni 6.1 e 6.2). */
export interface RefContext {
  /** Tipo del file in cui è scritto il riferimento. */
  fileKind:
    'requirements' | 'requirement-file' | 'decisions' | 'adr-file' | 'plan-file' | 'markdown';
  /** Numero dell'ADR in cui è scritto il testo, se è dentro un ADR. */
  adr?: number;
  /** Percorso del file in cui è scritto il riferimento: serve a trovare la cartella di destinazione di un link. */
  path?: string;
}

// Forme degli identificatori nel testo (format.md, sezione 6.2), in un'unica espressione che si legge da sinistra.
const ID_RE =
  /\b(?:ADR[-\s](\d+)(?:\s*\/\s*|\s+)D(\d+)(?!\d)|ADR[-\s](\d+)(?!\d)|(?:Req-|Requisito\s+|Requirement\s+)(\d+(?:\.\d+)*)(\.\*)?|(?:PLAN-|Piano\s+|Plan\s+)(\d+)(?!\d)|D(\d+)(?!\d))/giu;

/** Riferimenti negli identificatori di un testo semplice. `lineOf` dà la riga di una posizione nel testo. */
// Un indirizzo scritto per esteso nel testo (`https://...`), senza link: non contiene riferimenti.
const URL_RE = /\b[a-z][a-z0-9+.-]*:\/\/\S*/giu;

function scanText(text: string, lineOf: (i: number) => number, ctx: RefContext): RawReference[] {
  return identifierMatches(text, ctx).map(({ index, target, subtree }) => ({
    form: 'text',
    target,
    subtree,
    line: lineOf(index),
  }));
}

/** Un identificatore trovato in un testo, con la sua posizione: serve anche a marcarlo nell'HTML (ADR-006 D1). */
export interface IdentifierMatch {
  index: number;
  length: number;
  target: string;
  subtree: boolean;
}

/** Gli identificatori di un testo semplice (format.md, sezione 6.2), con posizione e lunghezza. */
export function identifierMatches(text: string, ctx: RefContext): IdentifierMatch[] {
  const out: IdentifierMatch[] = [];
  // Gli indirizzi diventano spazi della stessa lunghezza, così le posizioni (e le righe) restano quelle del testo.
  const scanned = text.replace(URL_RE, (u) => ' '.repeat(u.length));
  for (const m of scanned.matchAll(ID_RE)) {
    const push = (target: string, subtree = false) =>
      out.push({ index: m.index, length: m[0].length, target, subtree });
    if (m[1] && m[2]) push(decisionId(+m[1], +m[2]));
    else if (m[3]) push(adrId(+m[3]));
    else if (m[4]) push(reqId(parseNumber(m[4])), m[5] !== undefined);
    else if (m[6]) push(planId(+m[6]));
    else if (m[7] && ctx.adr !== undefined) push(decisionId(ctx.adr, +m[7])); // `Dn` vale solo dentro un ADR
  }
  return out;
}

const REQ_ANCHOR = /^req-(\d+(?:\.\d+)*)$/;
const ADR_ANCHOR = /^adr-(\d+)(?:-d(\d+))?$/;
const D_ANCHOR = /^d(\d+)$/;

/** Destinazione di un link (format.md, sezione 6.1); `undefined` se non indica un elemento. */
export function linkTarget(href: string, ctx: RefContext): string | undefined {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return undefined; // http:, mailto:, ...
  const hash = href.indexOf('#');
  const pathPart = hash < 0 ? href : href.slice(0, hash);
  const anchor = hash < 0 ? '' : decodeURIComponent(href.slice(hash + 1)).toLowerCase();
  let file: string;
  try {
    file = decodeURIComponent(pathPart.split('/').pop() ?? '');
  } catch {
    file = pathPart.split('/').pop() ?? '';
  }
  const lower = file.toLowerCase();
  let m: RegExpExecArray | null;

  if (lower === '') return anchorInSameFile(anchor, ctx);
  if (lower === 'requirements.md') {
    const r = REQ_ANCHOR.exec(anchor);
    return r ? reqId(parseNumber(r[1]!)) : undefined;
  }
  if ((m = /^req-(\d+(?:\.\d+)*)(?=[-.])/i.exec(lower)) && lower.endsWith('.md')) {
    const a = REQ_ANCHOR.exec(anchor);
    return reqId(parseNumber(a ? a[1]! : m[1]!));
  }
  if (lower === 'decisions.md') {
    if (!(m = ADR_ANCHOR.exec(anchor))) return undefined;
    return m[2] ? decisionId(+m[1]!, +m[2]) : adrId(+m[1]!);
  }
  if ((m = /^plan-(\d+)(?=[-.])/i.exec(lower)) && lower.endsWith('.md')) return planId(+m[1]!);
  // `ADR-NNN-...md` ovunque; `NNNN-...md` solo in una cartella degli ADR (`decisions/` o un suo altro nome), che
  // altrimenti non si distinguerebbe da altri file numerati.
  const adrFile =
    /^adr-(\d+)(?=[-.])/i.exec(lower) ??
    (isIn(ADR_FOLDERS, targetFolder(pathPart, ctx)) ? /^(\d+)(?=[-.])/.exec(lower) : null);
  if ((m = adrFile) && lower.endsWith('.md')) {
    const d = D_ANCHOR.exec(anchor);
    return d ? decisionId(+m[1]!, +d[1]!) : adrId(+m[1]!);
  }
  return undefined;
}

/**
 * Nome (in minuscolo) della cartella che contiene la destinazione di un link, risolto a partire dalla cartella del
 * file in cui è scritto; `undefined` se non si può ricavare.
 */
function targetFolder(pathPart: string, ctx: RefContext): string | undefined {
  const segments = pathPart.split('/').slice(0, -1);
  const dir = pathPart.startsWith('/') ? [] : (ctx.path?.split('/').slice(0, -1) ?? []);
  for (const s of segments) {
    if (s === '' || s === '.') continue;
    if (s === '..') dir.pop();
    else dir.push(s);
  }
  const folder = dir[dir.length - 1];
  if (folder === undefined) return undefined;
  try {
    return decodeURIComponent(folder).toLowerCase();
  } catch {
    return folder.toLowerCase();
  }
}

function anchorInSameFile(anchor: string, ctx: RefContext): string | undefined {
  let m: RegExpExecArray | null;
  if ((m = REQ_ANCHOR.exec(anchor))) return reqId(parseNumber(m[1]!));
  if ((m = ADR_ANCHOR.exec(anchor))) return m[2] ? decisionId(+m[1]!, +m[2]) : adrId(+m[1]!);
  if ((m = D_ANCHOR.exec(anchor)) && ctx.adr !== undefined) return decisionId(ctx.adr, +m[1]!);
  return undefined;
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
  // sottoalbero si riconosce come è scritto (format.md, sezione 6.3).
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
 * (ADR-006 D1). Il testo dei link non è interpretato (format.md, sezione 6.1).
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
 * dei link non sono interpretati (format.md, sezioni 2.1 e 6.1).
 */
export function inlineReferences(inline: Token, ctx: RefContext): RawReference[] {
  const children = inline.children ?? [];
  const { runs, links } = inlineRuns(inline);
  const refs: { child: number; ref: RawReference }[] = [];
  for (const l of links) {
    const target = linkTarget(String(children[l.child]!.attrGet('href') ?? ''), ctx);
    if (target)
      refs.push({ child: l.child, ref: { form: 'link', target, subtree: false, line: l.line } });
  }
  for (const r of runs) {
    const lineOf = (i: number) => r.breaks.filter((x) => x.at <= i).pop()!.line;
    for (const ref of scanText(r.text, lineOf, ctx)) refs.push({ child: r.pieces[0]!.child, ref });
  }
  // Nell'ordine del testo: i link e i tratti si alternano.
  return refs.sort((a, b) => a.child - b.child).map((r) => r.ref);
}

/** Identificatori scritti in un testo semplice, normalizzati (format.md, sezione 6.2); `Dn` da solo è escluso. */
export function identifiersIn(text: string): string[] {
  return scanText(text, () => 0, { fileKind: 'markdown' }).map((r) => r.target);
}
