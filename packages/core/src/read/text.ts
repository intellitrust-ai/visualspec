import type { Token } from 'markdown-it';
import { isLineBreakTag, withoutTags } from '../html';
import type { Priority, SectionType, Status } from './types';

/** Testo semplice di un token inline: testo e codice, senza formattazione. */
export function plainText(inline: Token | undefined): string {
  if (!inline?.children) return inline?.content ?? '';
  let out = '';
  for (const c of inline.children) {
    if (c.type === 'text' || c.type === 'code_inline') out += c.content;
    else if (c.type === 'softbreak' || c.type === 'hardbreak') out += ' ';
    else if (c.type === 'html_inline' && isLineBreakTag(c.content)) out += ' ';
  }
  return out.replace(/\s+/g, ' ').trim();
}

const LEADING_MARKERS = /^[\s\p{Extended_Pictographic}️‍]+/u;
const SEPARATOR = /^[^\p{L}\p{N}]*?[-–—.:]/u;

/**
 * Il titolo che segue il numero in un titolo di elemento: toglie emoji e marcatori, il separatore (format.md,
 * sezione 2.3) e un eventuale punto finale.
 */
export function titleAfterNumber(rest: string): string {
  let t = rest;
  const sep = SEPARATOR.exec(t);
  if (sep) t = t.slice(sep[0].length);
  t = t.replace(LEADING_MARKERS, '').trim();
  return t.replace(/\.$/, '').trim();
}

const REQ_TITLE = /^(?:requisito|requirement)\s+(\d+(?:\.\d+)*)(?![\d.]*\d)(.*)$/iu;
const ADR_TITLE = /^ADR[-\s](\d+)(?!\d)(.*)$/iu;
const PLAN_TITLE = /^PLAN[-\s](\d+)(?!\d)(.*)$/iu;
const DECISION_TITLE = /^D(\d+)(?!\d)(.*)$/iu;

export interface NumberedTitle {
  number: string;
  title: string;
}

function numbered(re: RegExp, text: string): NumberedTitle | undefined {
  const m = re.exec(text.trim());
  if (!m) return undefined;
  const rest = m[2] ?? '';
  // Dopo il numero ci vuole un separatore, uno spazio o niente: `D1x` non è un titolo di decisione.
  if (rest && !/^[\s\p{P}\p{S}]/u.test(rest)) return undefined;
  return { number: m[1]!, title: titleAfterNumber(rest) };
}

export const requirementTitle = (t: string) => numbered(REQ_TITLE, t);
export const adrTitle = (t: string) => numbered(ADR_TITLE, t);
export const planTitle = (t: string) => numbered(PLAN_TITLE, t);
export const decisionTitle = (t: string) => numbered(DECISION_TITLE, t);

/** Tipo di una sezione di ADR dal suo titolo (format.md, sezione 4.3). */
export function sectionType(title: string): SectionType {
  const t = title.replace(/^\s*\d+[.)]?\s+/, '').trim();
  if (/^(contesto|context)(?![\p{L}])/iu.test(t)) return 'contesto';
  if (/^(opzioni|alternative|alternativa|considered options|alternatives)(?![\p{L}])/iu.test(t)) {
    return 'opzioni';
  }
  if (/^(decisione|decisioni|decision|decisions)(?![\p{L}])/iu.test(t)) return 'decisioni';
  if (/^(conseguenze|consequences)(?![\p{L}])/iu.test(t)) return 'conseguenze';
  if (/^addendum/iu.test(t)) return 'addendum';
  return 'altra';
}

/** Testo di un valore senza formattazione markdown e senza i tag HTML ammessi (ADR-006 D6). */
export const plainValue = (v: string) => withoutTags(v).replace(/[*_`]/g, '').trim();

const STATUS_WORDS: [RegExp, Status][] = [
  [/\b(?:proposto|proposta|proposed|bozza|draft)\b/iu, 'proposto'],
  [/\b(?:accettato|accettata|accepted|deciso|decisa)\b/iu, 'accettato'],
  [/\b(?:in corso|in progress)\b/iu, 'in corso'],
  [
    /\b(?:implementato|implementata|implemented|completato|completata|completed|done)\b/iu,
    'implementato',
  ],
  [/\b(?:rifiutato|rifiutata|rejected)\b/iu, 'rifiutato'],
  [/\b(?:deprecato|deprecata|deprecated)\b/iu, 'deprecato'],
  [/\b(?:superato|superata|superseded)\b/iu, 'superato'],
];

/** Lo stato è la prima parola riconosciuta nel valore (format.md, sezione 2.4). */
export function recognizeStatus(value: string): Status | undefined {
  let best: { at: number; status: Status } | undefined;
  for (const [re, status] of STATUS_WORDS) {
    const m = re.exec(value);
    if (m && (!best || m.index < best.at)) best = { at: m.index, status };
  }
  return best?.status;
}

const PRIORITY_WORDS: [RegExp, Priority][] = [
  [/\b(?:alta|high)\b/iu, 'alta'],
  [/\b(?:media|medium)\b/iu, 'media'],
  [/\b(?:bassa|low)\b/iu, 'bassa'],
];

export function recognizePriority(value: string): Priority | undefined {
  let best: { at: number; priority: Priority } | undefined;
  for (const [re, priority] of PRIORITY_WORDS) {
    const m = re.exec(value);
    if (m && (!best || m.index < best.at)) best = { at: m.index, priority };
  }
  return best?.priority;
}

export const recognizeDate = (value: string) => /\b\d{4}-\d{2}-\d{2}\b/.exec(value)?.[0];

const norm = (name: string) => name.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
export const isStatusAttr = (name: string) => ['stato', 'status'].includes(norm(name));
export const isPriorityAttr = (name: string) => ['priorita', 'priority'].includes(norm(name));
export const isDateAttr = (name: string) => ['data', 'date'].includes(norm(name));
