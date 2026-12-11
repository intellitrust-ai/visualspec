import { numberedTitle } from '../../kit/text';
import type { SectionType } from './types';

const REQ_TITLE = /^(?:requisito|requirement)\s+(\d+(?:\.\d+)*)(?![\d.]*\d)(.*)$/iu;
const ADR_TITLE = /^ADR[-\s](\d+)(?!\d)(.*)$/iu;
const PLAN_TITLE = /^PLAN[-\s](\d+)(?!\d)(.*)$/iu;

export const requirementTitle = (t: string) => numberedTitle(REQ_TITLE, t);
export const adrTitle = (t: string) => numberedTitle(ADR_TITLE, t);
export const planTitle = (t: string) => numberedTitle(PLAN_TITLE, t);

/** Type of an ADR section from its heading (format-archcentric.md, section 4.3). */
export function sectionType(title: string): SectionType {
  const t = title.replace(/^\s*\d+[.)]?\s+/, '').trim();
  if (/^(contesto|context)(?![\p{L}])/iu.test(t)) return 'context';
  if (/^(opzioni|alternative|alternativa|considered options|alternatives)(?![\p{L}])/iu.test(t)) {
    return 'options';
  }
  if (/^(decisione|decisioni|decision|decisions)(?![\p{L}])/iu.test(t)) return 'decisions';
  if (/^(conseguenze|consequences)(?![\p{L}])/iu.test(t)) return 'consequences';
  if (/^addendum/iu.test(t)) return 'addendum';
  return 'other';
}

const STATUS_WORDS: [RegExp, string][] = [
  [/\b(?:proposto|proposta|proposed|bozza|draft)\b/iu, 'proposed'],
  [/\b(?:accettato|accettata|accepted|deciso|decisa)\b/iu, 'accepted'],
  [/\b(?:in corso|in progress)\b/iu, 'in-progress'],
  [
    /\b(?:implementato|implementata|implemented|completato|completata|completed|done)\b/iu,
    'implemented',
  ],
  [/\b(?:rifiutato|rifiutata|rejected)\b/iu, 'rejected'],
  [/\b(?:deprecato|deprecata|deprecated)\b/iu, 'deprecated'],
  [/\b(?:superato|superata|superseded)\b/iu, 'superseded'],
];

/** The status is the first recognised word in the value (format-archcentric.md, section 2.4). */
export function recognizeStatus(value: string): string | undefined {
  let best: { at: number; status: string } | undefined;
  for (const [re, status] of STATUS_WORDS) {
    const m = re.exec(value);
    if (m && (!best || m.index < best.at)) best = { at: m.index, status };
  }
  return best?.status;
}

const PRIORITY_WORDS: [RegExp, string][] = [
  [/\b(?:alta|high)\b/iu, 'high'],
  [/\b(?:media|medium)\b/iu, 'medium'],
  [/\b(?:bassa|low)\b/iu, 'low'],
];

export function recognizePriority(value: string): string | undefined {
  let best: { at: number; priority: string } | undefined;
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
