import type { DiagramBlock } from '@visualspec/protocol';
import type { Token } from 'markdown-it';
import { isDiagramFence } from '../diagrams';
import { HTML_ENV, blockTokenHtml, inlineHtml, type HtmlEnv } from '../html';
import { createMarkdown } from '../markdown';
import { identifierMatches, inlineRuns, linkTarget, type RefContext } from '../read/references';
import { parseDocument } from '../read/structure';

/**
 * Rendering HTML dei documenti (ADR-006 D1 e D2). Si parte dai token della lettura (`parseDocument`, la stessa
 * configurazione di markdown-it), così ciò che il documento mostra come riferimento è ciò che la lettura ha
 * registrato come riferimento, e il codice resta codice. Le classi e gli attributi prodotti sono descritti in
 * `DocumentResponse` (`@visualspec/protocol`).
 */

const md = createMarkdown();
const TokenClass = new md.core.State('', md, {}).Token;
const escape = md.utils.escapeHtml;

/** Stato del rendering di un documento: il numero del prossimo blocco di diagramma. */
const DIAGRAM = 'visualspecDiagram';

const defaultFence = md.renderer.rules.fence!;
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const t = tokens[idx]!;
  if (!isDiagramFence(t)) return defaultFence(tokens, idx, options, env, self);
  const n = Number(env?.[DIAGRAM] ?? 0);
  if (env) env[DIAGRAM] = n + 1;
  const at = t.attrGet('data-line');
  const line = at ? ` data-line="${at}"` : '';
  return `<div class="vs-diagram" data-diagram="${n}"${line}><pre><code>${escape(t.content)}</code></pre></div>\n`;
};

// L'HTML del documento non si copia mai: i tag ammessi sono riscritti, il resto diventa testo (ADR-006 D6). Un blocco
// HTML non può ricevere attributi: la sua riga (`data-line`) va su un segnaposto vuoto subito prima.
md.renderer.rules.html_inline = (tokens, idx) => inlineHtml(tokens[idx]!);
md.renderer.rules.html_block = (tokens, idx) => {
  const t = tokens[idx]!;
  const line = t.attrGet('data-line');
  const marker = line ? `<span class="vs-line" data-line="${line}"></span>` : '';
  return marker + blockTokenHtml(t);
};

export interface RenderOptions {
  /** Percorso del file, relativo alla cartella del progetto: serve a risolvere i link relativi. */
  path: string;
  /** Contesto dei riferimenti alla riga indicata (da 0, nel testo che si rende). */
  ctxAt: (line: number) => RefContext;
  /** L'elemento esiste: altrimenti il riferimento è marcato come non risolto (Requisito 9.3). */
  exists: (id: string) => boolean;
  /** I file del progetto: un link verso uno di essi porta alla sua vista documento. */
  files: ReadonlySet<string>;
  /** Elementi che iniziano a una riga (da 0): il titolo o la voce che li apre riceve `data-element`. */
  elementsAt?: ReadonlyMap<number, string>;
  /** Numero del primo blocco di diagramma, per un estratto di un documento. */
  diagramOffset?: number;
  /** Segna con `data-line` la riga (da 1) dei blocchi di primo livello: la vista documento ci arriva da un avviso. */
  lines?: boolean;
  /** Per un estratto: i tag HTML di blocco aperti prima del testo, le cui chiusure si tolgono (ADR-006 D6). */
  outsideTags?: readonly string[];
}

/** L'HTML di un testo markdown e i suoi blocchi di diagramma, numerati come in `findDiagramBlocks`. */
export function renderMarkdown(
  text: string,
  options: RenderOptions,
): { html: string; diagrams: DiagramBlock[] } {
  const htmlEnv: HtmlEnv = { outside: options.outsideTags ?? [] };
  const { tokens } = parseDocument(text, { [HTML_ENV]: htmlEnv });
  const marked = new Set<string>();
  const diagrams: DiagramBlock[] = [];
  const offset = options.diagramOffset ?? 0;
  tokens.forEach((t, i) => {
    const line = t.map?.[0];
    if (isDiagramFence(t)) diagrams.push({ index: offset + diagrams.length, code: t.content });
    if ((t.type === 'heading_open' || t.type === 'list_item_open') && line !== undefined) {
      const id = options.elementsAt?.get(line);
      if (id && !marked.has(id)) {
        t.attrSet('data-element', id);
        marked.add(id);
      }
    }
    // La riga dei blocchi di primo livello, da 1 come negli avvisi (Requisito 14): quelli che si aprono e quelli
    // senza contenuto annidato (blocchi di codice, linee orizzontali); non le chiusure.
    // I diagrammi la ricevono a ogni livello: la vista documento li raggiunge anche dentro un elenco.
    const top = t.block && t.level === 0 && t.nesting !== -1;
    if (options.lines && (top || isDiagramFence(t)) && line !== undefined) {
      t.attrSet('data-line', String(line + 1));
    }
    // I titoli non contengono riferimenti, come nella lettura: il titolo di un elemento ne contiene l'identificatore.
    if (t.type === 'inline' && tokens[i - 1]?.type !== 'heading_open') {
      markInline(t, options.ctxAt(line ?? 0), options);
    }
  });
  const env = { [DIAGRAM]: offset };
  return { html: md.renderer.render(tokens, md.options, env), diagrams };
}

/** L'HTML di un testo su una riga, come il valore di un attributo, con i riferimenti marcati. */
export function renderInline(text: string, ctx: RefContext, options: RenderOptions): string {
  const tokens = md.parseInline(text, {});
  for (const t of tokens) markInline(t, ctx, options);
  return md.renderer.render(tokens, md.options, {});
}

/**
 * Marca i riferimenti di un token inline: i link che indicano un elemento e gli identificatori nei testi fuori dai
 * link (format.md, sezioni 6.1 e 6.2). I tratti di testo sono quelli della lettura (`inlineRuns`), così ciò che si
 * marca è ciò che la lettura ha registrato: `ADR-004` a fine riga seguito da `D3`, o `ADR-004 **D3**`, è un unico
 * riferimento. Un riferimento che attraversa la formattazione o un a capo diventa più link con la stessa destinazione.
 */
function markInline(inline: Token, ctx: RefContext, options: RenderOptions) {
  const children = inline.children ?? [];
  const { runs, links } = inlineRuns(inline);
  for (const l of links) decorateLink(children[l.child]!, ctx, options);

  // Per ogni figlio di un tratto, i riferimenti che lo coprono (posizioni relative al figlio).
  const covered = new Map<number, { from: number; to: number; target: string; match: number }[]>();
  let match = 0;
  for (const r of runs) {
    for (const m of identifierMatches(r.text, ctx)) {
      match++;
      for (const p of r.pieces) {
        const from = Math.max(m.index, p.at);
        const to = Math.min(m.index + m.length, p.at + p.length);
        if (from >= to) continue;
        const list = covered.get(p.child) ?? [];
        list.push({ from: from - p.at, to: to - p.at, target: m.target, match });
        covered.set(p.child, list);
      }
    }
  }
  if (!covered.size) return;

  // Un `*` letto come enfasi dentro un riferimento (`Req-1.*`) torna testo, come nella lettura, insieme all'altro
  // `*` della coppia, così l'HTML resta ben formato.
  const literal = new Set<number>();
  const partner = emphasisPairs(children);
  for (const i of covered.keys()) {
    const c = children[i]!;
    if (c.type !== 'em_open' && c.type !== 'em_close') continue;
    literal.add(i);
    const other = partner.get(i);
    if (other !== undefined) literal.add(other);
  }

  const out: Token[] = [];
  /** La chiusura di ogni link prodotto, con il riferimento a cui appartiene. */
  const closes = new Map<Token, number>();
  children.forEach((c, i) => {
    const marks = covered.get(i);
    const isLiteral = literal.has(i);
    if (!marks && !isLiteral) {
      out.push(c);
      return;
    }
    const content =
      c.type === 'text' ? c.content : c.type === 'softbreak' ? '\n' : isLiteral ? '*' : undefined;
    if (content === undefined) {
      out.push(c); // `hardbreak`: resta com'è, il riferimento continua dopo
      return;
    }
    let at = 0;
    for (const m of marks ?? []) {
      if (m.from > at) out.push(textToken(content.slice(at, m.from)));
      const piece = textToken(content.slice(m.from, m.to));
      const last = out[out.length - 1];
      if (m.from === 0 && last && closes.get(last) === m.match) {
        out.splice(out.length - 1, 0, piece); // continua il link della parte precedente
      } else {
        const close = new TokenClass('link_close', 'a', -1);
        closes.set(close, m.match);
        out.push(referenceOpen(m.target, options), piece, close);
      }
      at = m.to;
    }
    if (at < content.length) out.push(textToken(content.slice(at)));
  });
  inline.children = out;
}

/** Le coppie di enfasi con `*` tra i figli di un inline: per ogni apertura la chiusura, e viceversa. */
function emphasisPairs(children: Token[]): Map<number, number> {
  const pairs = new Map<number, number>();
  const open: number[] = [];
  children.forEach((c, i) => {
    if (c.markup !== '*') return;
    if (c.type === 'em_open') open.push(i);
    else if (c.type === 'em_close') {
      const o = open.pop();
      if (o !== undefined) pairs.set(o, i).set(i, o);
    }
  });
  return pairs;
}

function textToken(content: string): Token {
  const t = new TokenClass('text', '', 0);
  t.content = content;
  return t;
}

function referenceOpen(id: string, options: RenderOptions): Token {
  const t = new TokenClass('link_open', 'a', 1);
  t.attrSet('href', '#');
  markReference(t, id, options);
  return t;
}

function markReference(t: Token, id: string, options: RenderOptions) {
  t.attrJoin('class', options.exists(id) ? 'vs-ref' : 'vs-ref vs-unresolved');
  t.attrSet('data-ref', id);
}

/** Un link: riferimento a un elemento, link a un altro file del progetto, oppure link esterno. */
function decorateLink(t: Token, ctx: RefContext, options: RenderOptions) {
  const href = String(t.attrGet('href') ?? '');
  const target = linkTarget(href, ctx);
  if (target) return markReference(t, target, options);
  if (/^https?:\/\//i.test(href)) {
    t.attrSet('target', '_blank');
    t.attrSet('rel', 'noopener noreferrer');
    return;
  }
  const file = relativeFile(options.path, href);
  if (file && options.files.has(file)) t.attrSet('data-path', file);
}

/** Il percorso, relativo al progetto, del file indicato da un link relativo; `undefined` se non è relativo. */
export function relativeFile(from: string, href: string): string | undefined {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//') || href.startsWith('#')) {
    return undefined;
  }
  const pathPart = href.split('#')[0]!.split('?')[0]!;
  if (!pathPart) return undefined;
  const dir = pathPart.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const s of pathPart.split('/')) {
    let seg: string;
    try {
      seg = decodeURIComponent(s);
    } catch {
      seg = s;
    }
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!dir.length) return undefined; // fuori dal progetto
      dir.pop();
    } else dir.push(seg);
  }
  return dir.join('/');
}
