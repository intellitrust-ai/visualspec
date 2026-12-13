import type { IdentifierMatch, LineScanner } from '../../kit/inline';
import type { DocumentContent, RawReference } from '../../model/types';
import type { ReferenceScanner } from '../adapter';
import { ac, type AcDocument } from './types';
import { ADR_FOLDERS, PLAN_FOLDERS, REQUIREMENT_FOLDERS, isIn } from './discover';
import { adrId, decisionId, parseNumber, planId, reqId } from './ids';

/** Where the text is: needed to resolve `Dn` and anchor-only links (format-archcentric.md, sections 6.1 and 6.2). */
export interface RefContext {
  /** Kind of the file the reference is written in. */
  fileKind:
    'requirements' | 'requirement-file' | 'decisions' | 'adr-file' | 'plan-file' | 'markdown';
  /** Number of the ADR the text is written in, if it is inside an ADR. */
  adr?: number;
  /** Path of the file the reference is written in: needed to find a link's target folder. */
  path?: string;
}

// Forms of the identifiers in the text (format-archcentric.md, section 6.2), in one expression read from the left.
const ID_RE =
  /\b(?:ADR[-\s](\d+)(?:\s*\/\s*|\s+)D(\d+(?:[a-z](?![\p{L}\d]))?)(?!\d)|ADR[-\s](\d+)(?!\d)|(?:Req-|Requisito\s+|Requirement\s+)(\d+(?:\.\d+)*)(\.\*)?|(?:PLAN-|Piano\s+|Plan\s+)(\d+)(?!\d)|D(\d+(?:[a-z](?![\p{L}\d]))?)(?!\d))/giu;

/** References in the identifiers of a plain text. `lineOf` gives the line of a position in the text. */
// An address written out in the text (`https://...`), without a link: it holds no references.
const URL_RE = /\b[a-z][a-z0-9+.-]*:\/\/\S*/giu;

function scanText(text: string, lineOf: (i: number) => number, ctx: RefContext): RawReference[] {
  return identifierMatches(text, ctx).map(({ index, target, subtree }) => ({
    form: 'text',
    target,
    subtree,
    line: lineOf(index),
  }));
}

/** The identifiers of a plain text (format-archcentric.md, section 6.2), with position and length. */
export function identifierMatches(text: string, ctx: RefContext): IdentifierMatch[] {
  const out: IdentifierMatch[] = [];
  // Addresses become spaces of the same length, so positions (and lines) stay those of the text.
  const scanned = text.replace(URL_RE, (u) => ' '.repeat(u.length));
  for (const m of scanned.matchAll(ID_RE)) {
    const push = (target: string, subtree = false) =>
      out.push({ index: m.index, length: m[0].length, target, subtree });
    if (m[1] && m[2]) push(decisionId(+m[1], m[2]));
    else if (m[3]) push(adrId(+m[3]));
    else if (m[4]) push(reqId(parseNumber(m[4])), m[5] !== undefined);
    else if (m[6]) push(planId(+m[6]));
    else if (m[7] && ctx.adr !== undefined) push(decisionId(ctx.adr, m[7])); // `Dn` counts only inside an ADR
  }
  return out;
}

const REQ_ANCHOR = /^req-(\d+(?:\.\d+)*)$/;
const ADR_ANCHOR = /^adr-(\d+)(?:-d(\d+[a-z]?))?$/;
const D_ANCHOR = /^d(\d+[a-z]?)$/;

/** Target of a link (format-archcentric.md, section 6.1); `undefined` if it does not point to an element. */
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
    return m[2] ? decisionId(+m[1]!, m[2]) : adrId(+m[1]!);
  }
  if ((m = /^plan-(\d+)(?=[-.])/i.exec(lower)) && lower.endsWith('.md')) return planId(+m[1]!);
  // `ADR-NNN-...md` anywhere; `NNNN-...md` only in an ADR folder (`decisions/` or another of its names), which
  // otherwise could not be told apart from other numbered files.
  const adrFile =
    /^adr-(\d+)(?=[-.])/i.exec(lower) ??
    (isIn(ADR_FOLDERS, topFolder(pathPart, ctx)) ? /^(\d+)(?=[-.])/.exec(lower) : null);
  if ((m = adrFile) && lower.endsWith('.md')) {
    const d = D_ANCHOR.exec(anchor);
    return d ? decisionId(+m[1]!, d[1]!) : adrId(+m[1]!);
  }
  return undefined;
}

/**
 * The element folder a link's target is in: the first in its path that is a requirement, ADR or plan folder (in lower
 * case). An ADR can be in a subfolder of `decisions/`, but the ADR folder is the top one, as for the files the format
 * claims (ADR-013 D3): `requirements/design/` is not one.
 */
function topFolder(pathPart: string, ctx: RefContext): string | undefined {
  return targetFolders(pathPart, ctx).find((f) =>
    [REQUIREMENT_FOLDERS, ADR_FOLDERS, PLAN_FOLDERS].some((folders) => isIn(folders, f)),
  );
}

/** The folders (in lower case) that contain a link's target, from the outermost. */
function targetFolders(pathPart: string, ctx: RefContext): string[] {
  const segments = pathPart.split('/').slice(0, -1);
  const dir = pathPart.startsWith('/') ? [] : (ctx.path?.split('/').slice(0, -1) ?? []);
  for (const s of segments) {
    if (s === '' || s === '.') continue;
    if (s === '..') dir.pop();
    else dir.push(s);
  }
  return dir.map((folder) => {
    try {
      return decodeURIComponent(folder).toLowerCase();
    } catch {
      return folder.toLowerCase();
    }
  });
}

function anchorInSameFile(anchor: string, ctx: RefContext): string | undefined {
  let m: RegExpExecArray | null;
  if ((m = REQ_ANCHOR.exec(anchor))) return reqId(parseNumber(m[1]!));
  if ((m = ADR_ANCHOR.exec(anchor))) return m[2] ? decisionId(+m[1]!, m[2]) : adrId(+m[1]!);
  if ((m = D_ANCHOR.exec(anchor)) && ctx.adr !== undefined) return decisionId(ctx.adr, m[1]!);
  return undefined;
}

/** Identifiers written in a plain text, normalised (format-archcentric.md, section 6.2); a bare `Dn` is excluded. */
export function identifiersIn(text: string): string[] {
  return scanText(text, () => 0, { fileKind: 'markdown' }).map((r) => r.target);
}

/** Recognition of the format's references at a point of a document (format-archcentric.md, sections 6.1 and 6.2). */
export const scannerOf = (ctx: RefContext): LineScanner => ({
  identifiers: (text) => identifierMatches(text, ctx),
  link: (href) => linkTarget(href, ctx),
});

/**
 * Reference recognition in a read document, line by line (from 0): `Dn` names a decision of the ADR that holds the
 * text, which in `decisions.md` depends on the line (format-archcentric.md, section 6.2).
 */
export function documentScanner(document: DocumentContent): ReferenceScanner {
  const { path, kind } = document;
  const fileKind = kind as RefContext['fileKind'];
  const number = (document as AcDocument).number;
  const adrs = document.elements.map(ac).filter((e) => e.kind === 'adr');
  const ctxAt = (line: number): RefContext => {
    const at = { fileKind, path };
    if (kind === 'adr-file' && number) return { ...at, adr: number[0]! };
    const adr = adrs.find((a) => line >= a.lineStart && line < a.lineEnd);
    return adr?.kind === 'adr' ? { ...at, adr: adr.number } : at;
  };
  return { at: (line) => scannerOf(ctxAt(line)) };
}
