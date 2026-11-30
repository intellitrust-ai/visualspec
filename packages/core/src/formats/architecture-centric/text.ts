import { numberedTitle } from '../../kit/text';
import type { Priority, Status } from '../../model/types';
import type { SectionType } from './types';

const REQ_TITLE = /^(?:requisito|requirement)\s+(\d+(?:\.\d+)*)(?![\d.]*\d)(.*)$/iu;
const ADR_TITLE = /^ADR[-\s](\d+)(?!\d)(.*)$/iu;
const PLAN_TITLE = /^PLAN[-\s](\d+)(?!\d)(.*)$/iu;

export const requirementTitle = (t: string) => numberedTitle(REQ_TITLE, t);
export const adrTitle = (t: string) => numberedTitle(ADR_TITLE, t);
export const planTitle = (t: string) => numberedTitle(PLAN_TITLE, t);

/** Tipo di una sezione di ADR dal suo titolo (format-archcentric.md, sezione 4.3). */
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

/** Lo stato è la prima parola riconosciuta nel valore (format-archcentric.md, sezione 2.4). */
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
