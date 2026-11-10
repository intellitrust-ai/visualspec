import type { DiagramBlock } from '@visualspec/protocol';
import type { Token } from 'markdown-it';
import { isDiagramFence } from '../diagrams';
import { createMarkdown } from '../markdown';
import { identifierMatches, linkTarget, type RefContext } from '../read/references';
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
  return `<div class="vs-diagram" data-diagram="${n}"><pre><code>${escape(t.content)}</code></pre></div>\n`;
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
}

/** L'HTML di un testo markdown e i suoi blocchi di diagramma, numerati come in `findDiagramBlocks`. */
export function renderMarkdown(
  text: string,
  options: RenderOptions,
): { html: string; diagrams: DiagramBlock[] } {
  const { tokens } = parseDocument(text);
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
 * link (format.md, sezioni 6.1 e 6.2). Un testo che continua sulla riga successiva si legge come uno solo, come
 * nella lettura, così `ADR-004` a fine riga seguito da `D3` è un unico riferimento.
 */
function markInline(inline: Token, ctx: RefContext, options: RenderOptions) {
  const children = inline.children ?? [];
  const out: Token[] = [];
  let run: Token[] = [];
  let inLink = 0;

  const flush = () => {
    if (!run.length) return;
    const text = run.map((t) => (t.type === 'text' ? t.content : '\n')).join('');
    const matches = identifierMatches(text, ctx);
    if (!matches.length) out.push(...run);
    let at = 0;
    for (const m of matches) {
      if (m.index > at) out.push(textToken(text.slice(at, m.index)));
      out.push(
        referenceOpen(m.target, options),
        textToken(text.slice(m.index, m.index + m.length)),
        new TokenClass('link_close', 'a', -1),
      );
      at = m.index + m.length;
    }
    if (matches.length && at < text.length) out.push(textToken(text.slice(at)));
    run = [];
  };

  for (const c of children) {
    if (!inLink && (c.type === 'text' || c.type === 'softbreak')) {
      run.push(c);
      continue;
    }
    flush();
    if (c.type === 'link_open') {
      inLink++;
      decorateLink(c, ctx, options);
    } else if (c.type === 'link_close') {
      inLink = Math.max(0, inLink - 1);
    }
    out.push(c);
  }
  flush();
  inline.children = out;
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
