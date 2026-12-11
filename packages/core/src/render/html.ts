import type { DiagramBlock } from '@visualspec/protocol';
import type { Token } from 'markdown-it';
import { isDiagramFence } from '../diagrams';
import { HTML_ENV, blockTokenHtml, inlineHtml, type HtmlEnv } from '../html';
import { createMarkdown } from '../markdown';
import { inlineRuns, type LineScanner } from '../kit/inline';
import { relativeFile } from '../kit/links';
import { parseDocument } from '../kit/parse';

export { relativeFile };

/**
 * HTML rendering of documents (ADR-006 D1 and D2). It starts from the reading's tokens (`parseDocument`, the same
 * markdown-it configuration), so what the document shows as a reference is what reading recorded as a reference, and
 * code stays code. The classes and attributes produced are described in `DocumentResponse` (`@visualspec/protocol`).
 */

const md = createMarkdown();
const TokenClass = new md.core.State('', md, {}).Token;
const escape = md.utils.escapeHtml;

/** Rendering state of a document: the number of the next diagram block. */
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

// The document's HTML is never copied: allowed tags are rewritten, the rest becomes text (ADR-006 D6). An HTML block
// cannot take attributes: its line (`data-line`) goes on an empty placeholder right before it.
md.renderer.rules.html_inline = (tokens, idx) => inlineHtml(tokens[idx]!);
md.renderer.rules.html_block = (tokens, idx) => {
  const t = tokens[idx]!;
  const line = t.attrGet('data-line');
  const marker = line ? `<span class="vs-line" data-line="${line}"></span>` : '';
  return marker + blockTokenHtml(t);
};

export interface RenderOptions {
  /** Path of the file, relative to the project folder: needed to resolve relative links. */
  path: string;
  /** Recognition of the format's references at the given line (from 0, in the text being rendered). */
  scanAt: (line: number) => LineScanner;
  /** The element exists: otherwise the reference is marked as unresolved (Requirement 9.3). */
  exists: (id: string) => boolean;
  /** The project's files: a link to one of them leads to its document view. */
  files: ReadonlySet<string>;
  /** Elements starting at a line (from 0): the heading or item opening them gets `data-element`. */
  elementsAt?: ReadonlyMap<number, string>;
  /** Number of the first diagram block, for an excerpt of a document. */
  diagramOffset?: number;
  /** Marks with `data-line` the line (from 1) of top-level blocks: the document view gets there from a warning. */
  lines?: boolean;
  /** For an excerpt: the block HTML tags open before the text, whose closes are removed (ADR-006 D6). */
  outsideTags?: readonly string[];
}

/** The HTML of a markdown text and its diagram blocks, numbered as in `findDiagramBlocks`. */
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
    // The line of top-level blocks, from 1 as in the warnings (Requirement 14): those that open and those without
    // nested content (code blocks, horizontal rules); not the closes.
    // Diagrams get it at every level: the document view reaches them inside a list too.
    const top = t.block && t.level === 0 && t.nesting !== -1;
    if (options.lines && (top || isDiagramFence(t)) && line !== undefined) {
      t.attrSet('data-line', String(line + 1));
    }
    // Headings hold no references, as in reading: an element's heading holds its identifier.
    if (t.type === 'inline' && tokens[i - 1]?.type !== 'heading_open') {
      markInline(t, options.scanAt(line ?? 0), options);
    }
  });
  const env = { [DIAGRAM]: offset };
  return { html: md.renderer.render(tokens, md.options, env), diagrams };
}

/** The HTML of a one-line text, like an attribute value, with the references marked. */
export function renderInline(text: string, scan: LineScanner, options: RenderOptions): string {
  const tokens = md.parseInline(text, {});
  for (const t of tokens) markInline(t, scan, options);
  return md.renderer.render(tokens, md.options, {});
}

/**
 * Marks the references of an inline token: the links pointing to an element and the identifiers in the texts outside
 * links (format-archcentric.md, sections 6.1 and 6.2). The text runs are the reading's (`inlineRuns`), so what is
 * marked is what reading recorded: `ADR-004` at the end of a line followed by `D3`, or `ADR-004 **D3**`, is a single
 * reference. A reference crossing formatting or a line break becomes several links with the same target.
 */
function markInline(inline: Token, scan: LineScanner, options: RenderOptions) {
  const children = inline.children ?? [];
  const { runs, links } = inlineRuns(inline);
  for (const l of links) decorateLink(children[l.child]!, scan, options);

  // For each child of a run, the references covering it (positions relative to the child).
  const covered = new Map<number, { from: number; to: number; target: string; match: number }[]>();
  let match = 0;
  for (const r of runs) {
    for (const m of scan.identifiers(r.text)) {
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

  // A `*` read as emphasis inside a reference (`Req-1.*`) goes back to text, as in reading, together with the other
  // `*` of the pair, so the HTML stays well formed.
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
  /** The close of each link produced, with the reference it belongs to. */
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
      out.push(c); // `hardbreak`: it stays as is, the reference continues after
      return;
    }
    let at = 0;
    for (const m of marks ?? []) {
      if (m.from > at) out.push(textToken(content.slice(at, m.from)));
      const piece = textToken(content.slice(m.from, m.to));
      const last = out[out.length - 1];
      if (m.from === 0 && last && closes.get(last) === m.match) {
        out.splice(out.length - 1, 0, piece); // continues the link of the previous piece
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

/** The emphasis pairs with `*` among an inline's children: for each opening the close, and vice versa. */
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

/** A link: reference to an element, link to another project file, or external link. */
function decorateLink(t: Token, scan: LineScanner, options: RenderOptions) {
  const href = String(t.attrGet('href') ?? '');
  const target = scan.link(href);
  if (target) return markReference(t, target, options);
  if (/^https?:\/\//i.test(href)) {
    t.attrSet('target', '_blank');
    t.attrSet('rel', 'noopener noreferrer');
    return;
  }
  const file = relativeFile(options.path, href);
  if (file && options.files.has(file)) t.attrSet('data-path', file);
}
