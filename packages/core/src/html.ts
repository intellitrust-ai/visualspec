import type { MarkdownIt, StateCore, Token } from 'markdown-it';

/**
 * The HTML allowed in documents (ADR-006 D6; format-archcentric.md, section 2.1): a few of the tags GitHub allows,
 * with a few attributes with checked values. Other tags stay text. Recognition uses CommonMark's tag grammar, the
 * same as markdown-it's.
 */

/** An allowed attribute: present or absent (`flag`), or with a value matching the expression. */
type AttributeRule = 'flag' | RegExp;

const NUMBER = /^\d{1,4}$/;
const ALIGN = /^(?:left|center|right|justify)$/i;
const CELL = { colspan: NUMBER, rowspan: NUMBER, align: ALIGN };

const ALLOWED: Readonly<Record<string, Readonly<Record<string, AttributeRule>>>> = {
  br: {},
  b: {},
  strong: {},
  i: {},
  em: {},
  sub: {},
  sup: {},
  ins: {},
  del: {},
  s: {},
  details: { open: 'flag' },
  summary: {},
  table: {},
  caption: {},
  thead: {},
  tbody: {},
  tfoot: {},
  tr: {},
  th: CELL,
  td: CELL,
  ul: {},
  ol: { start: NUMBER },
  li: {},
};

/** Tags without a close. */
const VOID = new Set(['br']);

/** Block tags: inside a paragraph, the paragraph becomes a `div` (a `<p>` cannot contain them). */
const BLOCK_TAGS = new Set([
  'details',
  'summary',
  'table',
  'caption',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'ul',
  'ol',
  'li',
]);

// CommonMark's grammar (section 6.6), as in markdown-it.
const NAME = '[A-Za-z][A-Za-z0-9-]*';
const ATTRIBUTE = String.raw`([a-zA-Z_:][a-zA-Z0-9:._-]*)(?:\s*=\s*([^"'=<>\`\x00-\x20]+|'[^']*'|"[^"]*"))?`;
const OPEN = String.raw`<(${NAME})((?:\s+[a-zA-Z_:][a-zA-Z0-9:._-]*(?:\s*=\s*(?:[^"'=<>\`\x00-\x20]+|'[^']*'|"[^"]*"))?)*)\s*\/?>`;
const CLOSE = String.raw`<\/(${NAME})\s*>`;
/** An inline comment, as markdown-it recognises it. */
const COMMENT = String.raw`<!---?>|<!--(?:[^-]|-[^-]|--[^>])*-->`;
/** A comment in an HTML block: like CommonMark's type 2 block, it ends at the first `-->`. */
const BLOCK_COMMENT = String.raw`<!---?>|<!--[\s\S]*?-->`;

const TAG = new RegExp(`^(?:(${COMMENT})|${OPEN}|${CLOSE})$`);
const TAGS_IN_BLOCK = new RegExp(`(${BLOCK_COMMENT})|${OPEN}|${CLOSE}`, 'g');
const BLOCK_TAG = new RegExp(`^(?:(${BLOCK_COMMENT})|${OPEN}|${CLOSE})$`);
const ATTRIBUTES = new RegExp(ATTRIBUTE, 'g');
const START = new RegExp(`^<\\/?(${NAME})`);

const escapeText = (s: string) =>
  s
    .replace(/&(?!#\d{1,7};|#[xX][0-9a-fA-F]{1,6};|[A-Za-z][A-Za-z0-9]{1,31};)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** A tag read: opening, close or comment. */
export type HtmlTag =
  | { kind: 'open'; name: string; attributes: string }
  | { kind: 'close'; name: string }
  | { kind: 'comment' };

function tagOf(m: RegExpExecArray | RegExpMatchArray): HtmlTag {
  if (m[1] !== undefined) return { kind: 'comment' };
  if (m[2] !== undefined) return { kind: 'open', name: m[2].toLowerCase(), attributes: m[3] ?? '' };
  return { kind: 'close', name: m[4]!.toLowerCase() };
}

/** The tag that takes all of `source`; `undefined` if it is not a valid tag. */
export function readTag(source: string): HtmlTag | undefined {
  const m = TAG.exec(source);
  return m ? tagOf(m) : undefined;
}

/** A tag name is allowed. */
const allowed = (name: string) => Object.hasOwn(ALLOWED, name);

/** The text starting at `source` is a comment or an allowed tag: only then does markdown-it read it as HTML. */
export function startsAllowedHtml(source: string): boolean {
  if (source.startsWith('<!--')) return true;
  const m = START.exec(source);
  return !!m && allowed(m[1]!.toLowerCase());
}

/** The `br` tag, which counts as a space in the text. */
export function isLineBreakTag(source: string): boolean {
  const tag = readTag(source);
  return tag?.kind === 'open' && tag.name === 'br';
}

/** An allowed opening tag, rewritten: name in lower case and only the allowed attributes, with checked values. */
function openTag(name: string, attributes: string): string {
  const rules = ALLOWED[name]!;
  const kept = new Map<string, string | true>();
  for (const m of attributes.matchAll(ATTRIBUTES)) {
    const attr = m[1]!.toLowerCase();
    // Only the rule's own attributes: `constructor` or `__proto__` are not allowed attributes.
    if (!Object.hasOwn(rules, attr) || kept.has(attr)) continue;
    const rule = rules[attr]!;
    if (rule === 'flag') {
      kept.set(attr, true);
      continue;
    }
    const raw = m[2] ?? '';
    const value = /^["']/.test(raw) ? raw.slice(1, -1) : raw;
    if (rule.test(value)) kept.set(attr, value.toLowerCase());
  }
  let out = `<${name}`;
  for (const [attr, value] of kept) out += value === true ? ` ${attr}` : ` ${attr}="${value}"`;
  return `${out}>`;
}

const closeTags = (names: string[]) => names.map((n) => `</${n}>`).join('');

/**
 * Where a tag was opened: in an inline text (it closes at the end of that text), in an HTML block (it closes at the
 * end of the markdown container holding it, or of the document), or before the excerpt being read (its close is not
 * written: the opening is not there).
 */
type Scope = 'inline' | 'block' | 'outside';

interface OpenTag {
  name: string;
  scope: Scope;
  /** Level of the HTML block that opened it, in markdown-it's tokens. */
  level: number;
}

/** An accepted close: the tags opened after the one being closed, to close first, and whether to write it. */
interface Closing {
  before: string[];
  write: boolean;
}

/**
 * The allowed tags still open in the document, in a single stack for HTML blocks and inline texts, so a close written
 * in a paragraph closes a tag opened by an HTML block. A close without an opening becomes text; a close that skips
 * other open tags closes them.
 */
class OpenTags {
  private readonly stack: OpenTag[];

  constructor(outside: readonly string[]) {
    this.stack = outside.map((name) => ({ name, scope: 'outside', level: -1 }));
  }

  /** Opens a tag; `false` if it stays text: an `<li>` outside an HTML list would break the list that holds it. */
  open(name: string, scope: Scope, level: number): boolean {
    if (name === 'li' && !this.stack.some((t) => t.name === 'ul' || t.name === 'ol')) return false;
    if (!VOID.has(name)) this.stack.push({ name, scope, level });
    return true;
  }

  /** Closes a tag; `undefined` if it is not open. */
  close(name: string): Closing | undefined {
    if (VOID.has(name)) return { before: [], write: false };
    const at = this.stack.map((t) => t.name).lastIndexOf(name);
    if (at < 0) return undefined;
    const write = this.stack[at]!.scope !== 'outside';
    const closed = this.closeFrom(at);
    return { before: write ? closed.slice(0, -1) : closed, write };
  }

  /** Closes the tags opened in the inline text just ended. */
  closeInline(): string[] {
    const at = this.stack.findIndex((t) => t.scope === 'inline');
    return at < 0 ? [] : this.closeFrom(at);
  }

  /** Closes the tags opened by HTML blocks inside a container that closes at level `level`. */
  closeDeeper(level: number): string[] {
    const at = this.stack.findIndex((t) => t.scope === 'block' && t.level > level);
    return at < 0 ? [] : this.closeFrom(at);
  }

  /** The names of the tags opened in the document and not yet closed. */
  names(): string[] {
    return this.stack.filter((t) => t.scope !== 'outside').map((t) => t.name);
  }

  /** Closes all the tags open in the document. */
  closeAll(): string[] {
    return this.closeFrom(0);
  }

  /** Removes from the stack the tags from `at` up: the names to close, from the last opened; not those outside the excerpt. */
  private closeFrom(at: number): string[] {
    return this.stack
      .splice(at)
      .reverse()
      .filter((t) => t.scope !== 'outside')
      .map((t) => t.name);
  }
}

/** The HTML of an HTML block of the document: allowed tags rewritten, the rest as text, comments removed. */
function blockHtml(content: string, open: OpenTags, level: number): string {
  let out = '';
  let at = 0;
  for (const m of content.matchAll(TAGS_IN_BLOCK)) {
    out += escapeText(content.slice(at, m.index));
    at = m.index + m[0].length;
    const tag = tagOf(m);
    if (tag.kind === 'comment') continue;
    if (!allowed(tag.name)) {
      out += escapeText(m[0]);
    } else if (tag.kind === 'open') {
      out += open.open(tag.name, 'block', level)
        ? openTag(tag.name, tag.attributes)
        : escapeText(m[0]);
    } else {
      const c = open.close(tag.name);
      out += c ? closeTags(c.before) + (c.write ? `</${tag.name}>` : '') : escapeText(m[0]);
    }
  }
  return out + escapeText(content.slice(at));
}

/** In markdown-it's environment: the tags open before the text (for an excerpt) and, after reading, those left. */
export const HTML_ENV = 'visualspecHtml';

export interface HtmlEnv {
  /** The block tags open before the text: their closes are removed without becoming text. */
  outside?: readonly string[];
  /** After reading: the tags opened by the text and left open at the end. */
  open?: string[];
}

/**
 * Recognises as HTML only the allowed tags and comments (ADR-006 D6): for the others markdown-it's `html_block` and
 * `html_inline` rules do not fire, and the line stays markdown, with the tag as text. Then it balances the tags of the
 * whole document (`balance`), so model and HTML see the same text and the HTML stays well formed.
 *
 * markdown-it's original rules are found among its rules (`__rules__`, undocumented): if a markdown-it version changed
 * them, the documents' HTML falls back to text, as with `html: false`, instead of failing.
 */
export function allowedHtml(md: MarkdownIt): boolean {
  const block = md.block.ruler.__rules__?.find((r) => r.name === 'html_block');
  const inline = md.inline.ruler.__rules__?.find((r) => r.name === 'html_inline');
  if (!block || !inline) {
    md.set({ html: false });
    return false;
  }
  const blockRule = block.fn;
  md.block.ruler.at(
    'html_block',
    (state, startLine, endLine, silent) => {
      const pos = state.bMarks[startLine]! + state.tShift[startLine]!;
      if (state.src.charCodeAt(pos) !== 0x3c /* < */) return false;
      if (!startsAllowedHtml(state.src.slice(pos, pos + 128))) return false;
      return blockRule(state, startLine, endLine, silent);
    },
    { alt: [...block.alt] },
  );
  const inlineRule = inline.fn;
  md.inline.ruler.at(
    'html_inline',
    (state, silent) => {
      if (state.src.charCodeAt(state.pos) !== 0x3c /* < */) return false;
      if (!startsAllowedHtml(state.src.slice(state.pos, state.pos + 128))) return false;
      return inlineRule(state, silent);
    },
    { alt: [...inline.alt] },
  );
  md.core.ruler.after('inline', 'html_balance', balance);
  return true;
}

/**
 * Balances the tags of the whole document, in token order:
 * - in HTML blocks it rewrites the allowed tags, encodes the rest and removes comments (`meta.html`);
 * - in inline texts closes without an opening become text, and open tags close at the end of the text (paragraph,
 *   cell, heading); a close can close a tag opened by an HTML block;
 * - a tag opened by an HTML block closes at the end of the markdown container (list item, quote) or of the document.
 * Inline comments stay as tokens, without HTML: reference reading counts their lines.
 */
function balance(state: StateCore): void {
  const env = state.env?.[HTML_ENV] as HtmlEnv | undefined;
  const open = new OpenTags(env?.outside ?? []);
  const tokens = state.tokens;
  const out: Token[] = [];
  tokens.forEach((t, i) => {
    if (t.block && t.nesting === -1) {
      const closed = open.closeDeeper(t.level);
      if (closed.length) out.push(htmlToken(state, closeTags(closed)));
    }
    if (t.type === 'html_block') {
      t.meta = { ...t.meta, html: blockHtml(t.content, open, t.level) };
    } else if (t.type === 'inline' && t.children && balanceInline(t, open, state)) {
      // A block tag in a paragraph: the paragraph becomes a `div`, which can contain it.
      const before = tokens[i - 1];
      const after = tokens[i + 1];
      if (
        before?.type === 'paragraph_open' &&
        !before.hidden &&
        after?.type === 'paragraph_close'
      ) {
        before.tag = after.tag = 'div';
        before.attrJoin('class', 'vs-paragraph');
      }
    }
    out.push(t);
  });
  if (env) env.open = open.names();
  const rest = open.closeAll();
  if (rest.length) out.push(htmlToken(state, closeTags(rest)));
  state.tokens = out;
}

/** Balances the tags of an inline text; `true` if it holds a block tag. */
function balanceInline(inline: Token, open: OpenTags, state: StateCore): boolean {
  const out: Token[] = [];
  let blockTag = false;
  const asText = (c: Token) => {
    const t = new state.Token('text', '', 0);
    t.content = c.content;
    out.push(t);
  };
  for (const c of inline.children!) {
    if (c.type !== 'html_inline') {
      out.push(c);
      continue;
    }
    const tag = readTag(c.content);
    if (!tag) {
      asText(c);
      continue;
    }
    if (tag.kind === 'comment') {
      out.push(c);
      continue;
    }
    if (!allowed(tag.name)) {
      asText(c);
      continue;
    }
    if (tag.kind === 'open') {
      if (!open.open(tag.name, 'inline', -1)) {
        asText(c);
        continue;
      }
      blockTag ||= BLOCK_TAGS.has(tag.name);
      out.push(c);
      continue;
    }
    const closing = open.close(tag.name);
    if (!closing) {
      asText(c);
      continue;
    }
    blockTag ||= BLOCK_TAGS.has(tag.name);
    for (const name of closing.before) out.push(closeToken(state, name));
    // The token stays even when it is not written: reference reading counts its lines.
    if (!closing.write) c.meta = { ...c.meta, hidden: true };
    out.push(c);
  }
  for (const name of open.closeInline()) out.push(closeToken(state, name));
  inline.children = out;
  return blockTag;
}

function closeToken(state: StateCore, name: string): Token {
  const t = new state.Token('html_inline', '', 0);
  t.content = `</${name}>`;
  return t;
}

/** An added HTML block, ready-made: the closes of the tags left open. */
function htmlToken(state: StateCore, html: string): Token {
  const t = new state.Token('html_block', '', 0);
  t.meta = { html };
  return t;
}

/** The HTML of an HTML block, already rebuilt by `allowedHtml`. */
export function blockTokenHtml(t: Token): string {
  return typeof t.meta?.html === 'string' ? t.meta.html : escapeText(t.content);
}

/** The HTML of an inline tag, already balanced by `allowedHtml`. */
export function inlineHtml(t: Token): string {
  if (t.meta?.hidden) return '';
  const tag = readTag(t.content);
  if (!tag || (tag.kind !== 'comment' && !allowed(tag.name))) return escapeText(t.content);
  if (tag.kind === 'comment') return '';
  return tag.kind === 'close' ? `</${tag.name}>` : openTag(tag.name, tag.attributes);
}

/** The text of a value without the allowed HTML tags and comments, which are not part of it. */
export function withoutTags(text: string): string {
  return text.replace(TAGS_IN_BLOCK, (s) => {
    const tag = tagOf(BLOCK_TAG.exec(s)!);
    return tag.kind === 'comment' || allowed(tag.name) ? '' : s;
  });
}
