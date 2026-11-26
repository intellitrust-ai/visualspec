import type { MarkdownIt, StateCore, Token } from 'markdown-it';

/**
 * L'HTML ammesso nei documenti (ADR-006 D6; format-archcentric.md, sezione 2.1): pochi tag tra quelli che ammette GitHub, con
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

/** Tag di blocco: dentro un paragrafo, il paragrafo diventa un `div` (un `<p>` non li può contenere). */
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

// La grammatica di CommonMark (sezione 6.6), come in markdown-it.
const NAME = '[A-Za-z][A-Za-z0-9-]*';
const ATTRIBUTE = String.raw`([a-zA-Z_:][a-zA-Z0-9:._-]*)(?:\s*=\s*([^"'=<>\`\x00-\x20]+|'[^']*'|"[^"]*"))?`;
const OPEN = String.raw`<(${NAME})((?:\s+[a-zA-Z_:][a-zA-Z0-9:._-]*(?:\s*=\s*(?:[^"'=<>\`\x00-\x20]+|'[^']*'|"[^"]*"))?)*)\s*\/?>`;
const CLOSE = String.raw`<\/(${NAME})\s*>`;
/** Un commento in linea, come lo riconosce markdown-it. */
const COMMENT = String.raw`<!---?>|<!--(?:[^-]|-[^-]|--[^>])*-->`;
/** Un commento in un blocco HTML: come il blocco di tipo 2 di CommonMark, finisce al primo `-->`. */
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

/** Un tag letto: apertura, chiusura o commento. */
export type HtmlTag =
  | { kind: 'open'; name: string; attributes: string }
  | { kind: 'close'; name: string }
  | { kind: 'comment' };

function tagOf(m: RegExpExecArray | RegExpMatchArray): HtmlTag {
  if (m[1] !== undefined) return { kind: 'comment' };
  if (m[2] !== undefined) return { kind: 'open', name: m[2].toLowerCase(), attributes: m[3] ?? '' };
  return { kind: 'close', name: m[4]!.toLowerCase() };
}

/** Il tag che occupa tutto `source`; `undefined` se non è un tag valido. */
export function readTag(source: string): HtmlTag | undefined {
  const m = TAG.exec(source);
  return m ? tagOf(m) : undefined;
}

/** Il nome di un tag è ammesso. */
const allowed = (name: string) => Object.hasOwn(ALLOWED, name);

/** Il testo che inizia a `source` è un commento o un tag ammesso: solo allora markdown-it lo legge come HTML. */
export function startsAllowedHtml(source: string): boolean {
  if (source.startsWith('<!--')) return true;
  const m = START.exec(source);
  return !!m && allowed(m[1]!.toLowerCase());
}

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
    // Solo gli attributi propri della regola: `constructor` o `__proto__` non sono attributi ammessi.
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
 * Dove è stato aperto un tag: in un testo in linea (si chiude alla fine di quel testo), in un blocco HTML (si chiude
 * alla fine del contenitore markdown che lo contiene, o del documento), oppure prima dell'estratto che si sta leggendo
 * (la sua chiusura non si scrive: l'apertura non c'è).
 */
type Scope = 'inline' | 'block' | 'outside';

interface OpenTag {
  name: string;
  scope: Scope;
  /** Livello del blocco HTML che l'ha aperto, nei token di markdown-it. */
  level: number;
}

/** Una chiusura accettata: i tag aperti dopo quello che si chiude, da chiudere prima, e se scriverla. */
interface Closing {
  before: string[];
  write: boolean;
}

/**
 * I tag ammessi ancora aperti nel documento, in un'unica pila per i blocchi HTML e i testi in linea, così una
 * chiusura scritta in un paragrafo chiude un tag aperto da un blocco HTML. Una chiusura senza apertura diventa testo;
 * una chiusura che salta altri tag aperti li chiude.
 */
class OpenTags {
  private readonly stack: OpenTag[];

  constructor(outside: readonly string[]) {
    this.stack = outside.map((name) => ({ name, scope: 'outside', level: -1 }));
  }

  /** Apre un tag; `false` se resta testo: un `<li>` fuori da un elenco HTML romperebbe l'elenco che lo contiene. */
  open(name: string, scope: Scope, level: number): boolean {
    if (name === 'li' && !this.stack.some((t) => t.name === 'ul' || t.name === 'ol')) return false;
    if (!VOID.has(name)) this.stack.push({ name, scope, level });
    return true;
  }

  /** Chiude un tag; `undefined` se non è aperto. */
  close(name: string): Closing | undefined {
    if (VOID.has(name)) return { before: [], write: false };
    const at = this.stack.map((t) => t.name).lastIndexOf(name);
    if (at < 0) return undefined;
    const write = this.stack[at]!.scope !== 'outside';
    const closed = this.closeFrom(at);
    return { before: write ? closed.slice(0, -1) : closed, write };
  }

  /** Chiude i tag aperti nel testo in linea appena finito. */
  closeInline(): string[] {
    const at = this.stack.findIndex((t) => t.scope === 'inline');
    return at < 0 ? [] : this.closeFrom(at);
  }

  /** Chiude i tag aperti dai blocchi HTML dentro un contenitore che si chiude al livello `level`. */
  closeDeeper(level: number): string[] {
    const at = this.stack.findIndex((t) => t.scope === 'block' && t.level > level);
    return at < 0 ? [] : this.closeFrom(at);
  }

  /** I nomi dei tag aperti nel documento e non ancora chiusi. */
  names(): string[] {
    return this.stack.filter((t) => t.scope !== 'outside').map((t) => t.name);
  }

  /** Chiude tutti i tag aperti nel documento. */
  closeAll(): string[] {
    return this.closeFrom(0);
  }

  /** Toglie dalla pila i tag da `at` in su: i nomi da chiudere, dall'ultimo aperto; non quelli fuori dall'estratto. */
  private closeFrom(at: number): string[] {
    return this.stack
      .splice(at)
      .reverse()
      .filter((t) => t.scope !== 'outside')
      .map((t) => t.name);
  }
}

/** L'HTML di un blocco HTML del documento: tag ammessi riscritti, il resto come testo, commenti tolti. */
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

/** Nell'ambiente di markdown-it: i tag aperti prima del testo (per un estratto) e, dopo la lettura, quelli rimasti. */
export const HTML_ENV = 'visualspecHtml';

export interface HtmlEnv {
  /** I tag di blocco aperti prima del testo: le loro chiusure si tolgono senza diventare testo. */
  outside?: readonly string[];
  /** Dopo la lettura: i tag aperti dal testo e rimasti aperti alla fine. */
  open?: string[];
}

/**
 * Riconosce come HTML solo i tag ammessi e i commenti (ADR-006 D6): per gli altri le regole `html_block` e
 * `html_inline` di markdown-it non scattano, e la riga resta markdown, con il tag come testo. Poi bilancia i tag di
 * tutto il documento (`balance`), così modello e HTML vedono lo stesso testo e l'HTML resta ben formato.
 *
 * Le regole originali di markdown-it si trovano tra le sue regole (`__rules__`, non documentato): se una versione di
 * markdown-it le cambiasse, l'HTML dei documenti torna testo, come con `html: false`, invece di fallire.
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
 * Bilancia i tag di tutto il documento, nell'ordine dei token:
 * - nei blocchi HTML riscrive i tag ammessi, codifica il resto e toglie i commenti (`meta.html`);
 * - nei testi in linea le chiusure senza apertura diventano testo, e i tag aperti si chiudono alla fine del testo
 *   (paragrafo, cella, titolo); una chiusura può chiudere un tag aperto da un blocco HTML;
 * - un tag aperto da un blocco HTML si chiude alla fine del contenitore markdown (voce di elenco, citazione) o del
 *   documento.
 * I commenti in linea restano come token, senza HTML: la lettura dei riferimenti ne conta le righe.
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
      // Un tag di blocco in un paragrafo: il paragrafo diventa un `div`, che lo può contenere.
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

/** Bilancia i tag di un testo in linea; `true` se contiene un tag di blocco. */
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
    // Il token resta anche quando non si scrive: la lettura dei riferimenti ne conta le righe.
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

/** Un blocco HTML aggiunto, già pronto: le chiusure dei tag lasciati aperti. */
function htmlToken(state: StateCore, html: string): Token {
  const t = new state.Token('html_block', '', 0);
  t.meta = { html };
  return t;
}

/** L'HTML di un blocco HTML, già ricostruito da `allowedHtml`. */
export function blockTokenHtml(t: Token): string {
  return typeof t.meta?.html === 'string' ? t.meta.html : escapeText(t.content);
}

/** L'HTML di un tag in linea, già bilanciato da `allowedHtml`. */
export function inlineHtml(t: Token): string {
  if (t.meta?.hidden) return '';
  const tag = readTag(t.content);
  if (!tag || (tag.kind !== 'comment' && !allowed(tag.name))) return escapeText(t.content);
  if (tag.kind === 'comment') return '';
  return tag.kind === 'close' ? `</${tag.name}>` : openTag(tag.name, tag.attributes);
}

/** Il testo di un valore senza i tag HTML ammessi e i commenti, che non ne fanno parte. */
export function withoutTags(text: string): string {
  return text.replace(TAGS_IN_BLOCK, (s) => {
    const tag = tagOf(BLOCK_TAG.exec(s)!);
    return tag.kind === 'comment' || allowed(tag.name) ? '' : s;
  });
}
