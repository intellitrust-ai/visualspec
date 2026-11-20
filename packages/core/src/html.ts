import type { MarkdownIt, StateCore, Token } from 'markdown-it';

/**
 * L'HTML ammesso nei documenti (ADR-006 D6; format.md, sezione 2.1): pochi tag tra quelli che ammette GitHub, con
 * pochi attributi dai valori controllati. Gli altri tag restano testo. Il riconoscimento usa la grammatica dei tag di
 * CommonMark, la stessa di markdown-it.
 */

/** Un attributo ammesso: presente o assente (`flag`), oppure con un valore che rispetta l'espressione. */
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

/** Tag senza chiusura. */
const VOID = new Set(['br']);

// La grammatica di CommonMark (sezione 6.6), come in markdown-it.
const NAME = '[A-Za-z][A-Za-z0-9-]*';
const ATTRIBUTE = String.raw`([a-zA-Z_:][a-zA-Z0-9:._-]*)(?:\s*=\s*([^"'=<>\`\x00-\x20]+|'[^']*'|"[^"]*"))?`;
const OPEN = String.raw`<(${NAME})((?:\s+[a-zA-Z_:][a-zA-Z0-9:._-]*(?:\s*=\s*(?:[^"'=<>\`\x00-\x20]+|'[^']*'|"[^"]*"))?)*)\s*\/?>`;
const CLOSE = String.raw`<\/(${NAME})\s*>`;
const COMMENT = String.raw`<!---?>|<!--(?:[^-]|-[^-]|--[^>])*-->`;

const TAG = new RegExp(`^(?:(${COMMENT})|${OPEN}|${CLOSE})$`);
const TAGS_IN_TEXT = new RegExp(`(${COMMENT})|${OPEN}|${CLOSE}`, 'g');
const ATTRIBUTES = new RegExp(ATTRIBUTE, 'g');
const START = new RegExp(`^<\\/?(${NAME})`);

const escapeText = (s: string) =>
  s
    .replace(/&(?!#\d{1,7};|#[xX][0-9a-fA-F]{1,6};|[A-Za-z][A-Za-z0-9]{1,31};)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Un tag letto: apertura, chiusura o commento. */
export type HtmlTag =
  | { kind: 'open'; name: string; attributes: string }
  | { kind: 'close'; name: string }
  | { kind: 'comment' };

/** Il tag che occupa tutto `source`; `undefined` se non è un tag valido. */
export function readTag(source: string): HtmlTag | undefined {
  const m = TAG.exec(source);
  if (!m) return undefined;
  if (m[1] !== undefined) return { kind: 'comment' };
  if (m[2] !== undefined) return { kind: 'open', name: m[2].toLowerCase(), attributes: m[3] ?? '' };
  return { kind: 'close', name: m[4]!.toLowerCase() };
}

/** Il testo che inizia a `source` è un commento o un tag ammesso: solo allora markdown-it lo legge come HTML. */
export function startsAllowedHtml(source: string): boolean {
  if (source.startsWith('<!--')) return true;
  const m = START.exec(source);
  return !!m && Object.hasOwn(ALLOWED, m[1]!.toLowerCase());
}

/** Il nome di un tag è ammesso. */
const allowed = (name: string) => Object.hasOwn(ALLOWED, name);

/** Il tag `br`, che nel testo vale come uno spazio. */
export function isLineBreakTag(source: string): boolean {
  const tag = readTag(source);
  return tag?.kind === 'open' && tag.name === 'br';
}

/** Un tag di apertura ammesso, riscritto: nome in minuscolo e solo gli attributi ammessi, con valori controllati. */
function openTag(name: string, attributes: string): string {
  const rules = ALLOWED[name]!;
  const kept = new Map<string, string | true>();
  for (const m of attributes.matchAll(ATTRIBUTES)) {
    const attr = m[1]!.toLowerCase();
    const rule = rules[attr];
    if (!rule || kept.has(attr)) continue;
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

/**
 * I tag ammessi ancora aperti, per chiuderli al momento giusto: una chiusura senza apertura corrispondente diventa
 * testo, una chiusura che salta altri tag aperti li chiude.
 */
export class OpenTags {
  private readonly stack: string[] = [];

  /** L'HTML di un tag ammesso (già letto da `readTag`), oppure il suo testo codificato se non si può usare. */
  tag(tag: HtmlTag, source: string): string {
    if (tag.kind === 'comment') return '';
    if (!allowed(tag.name)) return escapeText(source);
    if (tag.kind === 'open') {
      if (!VOID.has(tag.name)) this.stack.push(tag.name);
      return openTag(tag.name, tag.attributes);
    }
    if (VOID.has(tag.name)) return '';
    const at = this.stack.lastIndexOf(tag.name);
    if (at < 0) return escapeText(source);
    return this.closeFrom(at);
  }

  /** Chiude tutti i tag ancora aperti. */
  closeAll(): string {
    return this.closeFrom(0);
  }

  private closeFrom(at: number): string {
    return this.stack
      .splice(at)
      .reverse()
      .map((name) => `</${name}>`)
      .join('');
  }
}

/** L'HTML di un blocco HTML del documento: tag ammessi riscritti, il resto come testo, commenti tolti. */
export function blockHtml(content: string, open: OpenTags): string {
  let out = '';
  let at = 0;
  for (const m of content.matchAll(TAGS_IN_TEXT)) {
    out += escapeText(content.slice(at, m.index));
    out += open.tag(readTag(m[0])!, m[0]);
    at = m.index + m[0].length;
  }
  return out + escapeText(content.slice(at));
}

/**
 * Riconosce come HTML solo i tag ammessi e i commenti (ADR-006 D6): per gli altri le regole `html_block` e
 * `html_inline` di markdown-it non scattano, e la riga resta markdown, con il tag come testo. Poi, in ogni riga,
 * toglie i commenti, fa diventare testo le chiusure senza apertura e chiude i tag lasciati aperti, così modello e HTML
 * vedono lo stesso testo e l'HTML di una riga resta chiuso.
 */
export function allowedHtml(md: MarkdownIt): void {
  const block = md.block.ruler.__rules__.find((r) => r.name === 'html_block')!;
  const blockRule = block.fn;
  md.block.ruler.at(
    'html_block',
    (state, startLine, endLine, silent) => {
      const pos = state.bMarks[startLine]! + state.tShift[startLine]!;
      if (!startsAllowedHtml(state.src.slice(pos, pos + 128))) return false;
      return blockRule(state, startLine, endLine, silent);
    },
    { alt: [...block.alt] },
  );
  const inline = md.inline.ruler.__rules__.find((r) => r.name === 'html_inline')!;
  const inlineRule = inline.fn;
  md.inline.ruler.at(
    'html_inline',
    (state, silent) => {
      if (!startsAllowedHtml(state.src.slice(state.pos, state.pos + 128))) return false;
      return inlineRule(state, silent);
    },
    { alt: [...inline.alt] },
  );
  md.core.ruler.after('inline', 'html_balance', (state: StateCore) => {
    for (const t of state.tokens) if (t.type === 'inline' && t.children) balance(t, state);
  });
}

/** Commenti tolti, chiusure senza apertura come testo, tag aperti chiusi alla fine della riga. */
function balance(inline: Token, state: StateCore) {
  const out: Token[] = [];
  const open: string[] = [];
  for (const c of inline.children!) {
    if (c.type !== 'html_inline') {
      out.push(c);
      continue;
    }
    const tag = readTag(c.content);
    if (!tag || tag.kind === 'comment') continue;
    if (tag.kind === 'open') {
      if (!VOID.has(tag.name)) open.push(tag.name);
      out.push(c);
      continue;
    }
    const at = open.lastIndexOf(tag.name);
    if (VOID.has(tag.name)) continue;
    if (at < 0) {
      const text = new state.Token('text', '', 0);
      text.content = c.content;
      out.push(text);
      continue;
    }
    // Chiude anche i tag aperti dopo quello che si chiude.
    for (const name of open.splice(at).reverse()) out.push(closeToken(state, name));
  }
  for (const name of open.reverse()) out.push(closeToken(state, name));
  inline.children = out;
}

function closeToken(state: StateCore, name: string): Token {
  const t = new state.Token('html_inline', '', 0);
  t.content = `</${name}>`;
  return t;
}

/** L'HTML di un tag in linea, già bilanciato da `allowedHtml`. */
export function inlineHtml(content: string): string {
  const tag = readTag(content);
  if (!tag) return escapeText(content);
  if (tag.kind === 'comment') return '';
  if (tag.kind === 'close') return allowed(tag.name) ? `</${tag.name}>` : escapeText(content);
  return allowed(tag.name) ? openTag(tag.name, tag.attributes) : escapeText(content);
}
