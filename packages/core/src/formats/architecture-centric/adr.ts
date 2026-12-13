import { adrId } from './ids';
import { readBody } from './elements';
import { presentation } from './roles';
import type { RefContext } from './references';
import { levelOneExtrasAsTwo } from './requirements';
import { endOf, linesText, type Heading, type Parsed } from '../../kit/parse';
import {
  bodyDecisions,
  decisionLabel,
  decisionTitle,
  headingDecision,
  type DecisionPart,
} from '../../kit/decisions';
import { adrTitle, sectionType } from './text';
import type { Warning } from '../../model/types';
import type { AcSection, AdrElement, DecisionElement } from './types';

type Read = { elements: (AdrElement | DecisionElement)[] };

/** An ADR file (format-archcentric.md, sections 4.1-4.4): the number comes from the file name. */
export function readAdrFile(p: Parsed, path: string, number: number, warnings: Warning[]): Read {
  const id = adrId(number);
  const headings = levelOneExtrasAsTwo(p, path, warnings, id);
  const h1 = headings.find((h) => h.level === 1);
  let title = h1?.text ?? '';
  if (!h1) {
    warnings.push({
      kind: 'missing-title',
      format: true,
      params: { id },
      path,
      line: 1,
      element: id,
    });
  } else {
    const t = adrTitle(h1.text);
    if (t) {
      title = t.title;
      if (+t.number !== number) {
        warnings.push({
          kind: 'number-mismatch',
          format: true,
          params: { title: adrId(+t.number), file: id },
          path,
          line: h1.line + 1,
          element: id,
        });
      }
    }
  }
  const open: Heading = h1 ?? { level: 1, line: 0, index: -1, text: '' };
  const inner = headings.filter((h) => h.level > 1);
  return {
    elements: readAdr(p, path, number, title, open, p.lineCount, inner, 1, 'adr-file', warnings),
  };
}

/**
 * `decisions.md` (format-archcentric.md, section 4.5): one ADR per level-2 heading, which holds the number; inside the
 * ADR all headings are one level lower.
 */
export function readDecisionsFile(p: Parsed, path: string, warnings: Warning[]) {
  const title = p.headings.find((h) => h.level === 1)?.text;
  const elements: (AdrElement | DecisionElement)[] = [];
  const level2 = p.headings.filter((h) => h.level === 2);
  for (const h of level2) {
    const t = adrTitle(h.text);
    if (!t) {
      warnings.push({
        kind: 'unrecognised-title',
        format: true,
        params: { heading: h.text, expected: 'adr' },
        path,
        line: h.line + 1,
      });
      continue;
    }
    const end = endOf(p, p.headings, p.headings.indexOf(h));
    const inner = p.headings.filter((x) => x.line > h.line && x.line < end);
    elements.push(...readAdr(p, path, +t.number, t.title, h, end, inner, 2, 'decisions', warnings));
  }
  return { title, elements };
}

function readAdr(
  p: Parsed,
  path: string,
  number: number,
  title: string,
  open: Heading,
  end: number,
  inner: Heading[],
  base: number,
  fileKind: 'adr-file' | 'decisions',
  warnings: Warning[],
): (AdrElement | DecisionElement)[] {
  const id = adrId(number);
  const ctx: RefContext = { fileKind, adr: number, path };
  const sectionLevel = base + 1;
  const subLevel = base + 2;

  // Sections (headings of level base+1) and decisions written as headings.
  const sections: AcSection[] = [];
  const headingDecisions: (DecisionPart & { inAddendum: boolean })[] = [];
  let current: AcSection | undefined;
  inner.forEach((h) => {
    const hEnd = endIn(inner, h, end);
    if (h.level === sectionLevel) {
      const d = decisionTitle(h.text);
      if (d) {
        current = undefined;
        headingDecisions.push({
          ...headingDecision(h, d.number, d.title, hEnd, d.suffix),
          inAddendum: false,
        });
        return;
      }
      current = {
        type: sectionType(h.text),
        title: h.text,
        line: h.line + 1,
        lineStart: h.line,
        lineEnd: hEnd,
      };
      sections.push(current);
    } else if (h.level === subLevel) {
      const d = decisionTitle(h.text);
      if (d) {
        headingDecisions.push({
          ...headingDecision(h, d.number, d.title, hEnd, d.suffix),
          inAddendum: current?.type === 'addendum',
        });
      }
    }
  });

  // If there are decisions written as headings outside the addenda, the decisions are only the headings; otherwise
  // the numbered list or the free text of the decisions section counts, plus the addenda headings
  // (format-archcentric.md, sections 4.3 and 4.4).
  let parts: DecisionPart[];
  if (headingDecisions.some((d) => !d.inAddendum)) {
    parts = headingDecisions;
  } else {
    const section = sections.find((s) => s.type === 'decisions');
    parts = [
      ...(section
        ? bodyDecisions(p, section, (after, line) =>
            warnings.push({
              kind: 'discontinuous-list',
              params: { after },
              path,
              line,
              element: id,
            }),
          )
        : []),
      ...headingDecisions,
    ];
  }

  const decisions: DecisionElement[] = [];
  const seen = new Set<string>();
  for (const d of parts) {
    const label = decisionLabel(d);
    const did = `${id}/${label}`;
    if (seen.has(label)) {
      warnings.push({
        kind: 'duplicate-decision',
        params: { id: did },
        path,
        line: d.line,
        element: did,
      });
      continue;
    }
    seen.add(label);
    const h: Heading = d.heading ?? { level: 0, line: d.lineStart, index: -1, text: '' };
    const body = readBody(p, h, d.lineEnd, ctx, path, did, warnings);
    decisions.push({
      kind: 'decision',
      id: did,
      ...presentation('decision', did),
      parent: id,
      number: d.number,
      title: d.title,
      ...(d.summary ? { summary: d.summary } : {}),
      path,
      line: d.line,
      lineStart: d.lineStart,
      lineEnd: d.lineEnd,
      text: linesText(p, d.textStart, d.lineEnd),
      attributes: body.attributes,
      references: body.references,
    });
  }

  const body = readBody(p, open, end, ctx, path, id, warnings, {
    priority: false,
    exclude: decisions.map((d) => [d.lineStart, d.lineEnd] as [number, number]),
  });
  const adr: AdrElement = {
    kind: 'adr',
    id,
    ...presentation('adr', id),
    number,
    title,
    path,
    line: open.line + 1,
    lineStart: open.line,
    lineEnd: end,
    text: linesText(p, open.index >= 0 ? open.line + 1 : 0, end),
    attributes: body.attributes,
    references: body.references,
    ...(body.status ? { status: body.status } : {}),
    ...(body.date ? { date: body.date } : {}),
    sections,
    decisions: decisions.map((d) => d.id),
  };
  return [adr, ...decisions];
}

function endIn(inner: Heading[], h: Heading, end: number): number {
  const i = inner.indexOf(h);
  for (let k = i + 1; k < inner.length; k++) if (inner[k]!.level <= h.level) return inner[k]!.line;
  return end;
}
