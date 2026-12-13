import { citations } from '../../kit/attributes';
import {
  bodyDecisions,
  decisionLabel,
  decisionTitle,
  headingDecision,
  type DecisionPart,
} from '../../kit/decisions';
import { endOf, linesText, type Heading, type Parsed } from '../../kit/parse';
import { checkboxes } from '../../kit/tasks';
import { plainText } from '../../kit/text';
import type { DocumentContent, RawReference, Warning } from '../../model/types';
import { capabilityId, changeId, decisionId, requirementId } from './ids';
import { scannerOf } from './references';
import type { Delta, Operation, OsClaim, OsDocument, OsElement, Purpose } from './types';

const REQUIREMENT = /^Requirement:\s*(.+)$/i;
const SCENARIO = /^Scenario:\s*(.*)$/i;
const OPERATION = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i;
const RENAME = /^(FROM|TO):\s*(?:#+\s*)?(?:Requirement:\s*)?(.+?)\s*$/i;
/**
 * The level-1 headings of OpenSpec's templates, which are not titles of the document (ADR-014 D2). The level-1
 * heading of a capability's `spec.md` is never a title either: `openspec archive` writes it as
 * `# <capability> Specification`, and the capability is named by its folder.
 */
const TEMPLATE_TITLE = /^(?:proposal|change|design|tasks|spec delta)$/i;
/** The prefix of a proposal's title. */
const PROPOSAL_PREFIX = /^(?:proposal|change)\s*:\s*/i;

/**
 * Reads a document of the format (ADR-006 D3; ADR-014 D2): a pure function, which does not see the other documents.
 * The status that depends on the file's location is already here (ADR-014 D6); the one that depends on other files
 * (a change's progress) comes from `link`. The warnings are those of Requirement 22.6 visible in the document alone.
 */
export function read(
  file: OsClaim,
  p: Parsed,
  warnings: Warning[],
): Omit<DocumentContent, 'warnings'> {
  const h1 = p.headings.find((h) => h.level === 1);
  const own = h1 && file.type !== 'capability' && !TEMPLATE_TITLE.test(h1.text) ? h1 : undefined;
  const doc: Omit<OsDocument, 'warnings'> = {
    path: file.path,
    kind: file.kind,
    type: file.type,
    ...(file.capability !== undefined ? { capability: file.capability } : {}),
    ...(file.change ? { change: file.change } : {}),
    ...(own ? { title: own.text } : {}),
    elements: [],
  };
  switch (file.type) {
    case 'capability':
      doc.elements = readCapability(file, p, h1);
      scenarios(file, p, warnings);
      break;
    case 'proposal':
      doc.elements = [readProposal(file, p, h1, own)];
      break;
    case 'design':
      doc.elements = readDesign(file, p, warnings);
      break;
    case 'tasks':
      doc.progress = checkboxes(p);
      break;
    case 'delta': {
      // Already applied to the specs (ADR-014 D4): only a text.
      if (file.change!.archived) {
        doc.textOnly = true;
        break;
      }
      const r = readDelta(file, p, warnings);
      doc.deltas = r.deltas;
      doc.elements = r.elements;
      if (r.purpose) doc.purpose = r.purpose;
      scenarios(file, p, warnings);
      break;
    }
  }
  return doc;
}

/**
 * The citations of an element, as written: `link` derives the references from them, with the anchors mapped to the
 * project's requirements (ADR-014 D5).
 */
const cited = (references: RawReference[]) => ({ references, citations: references });

/** A capability, with the purpose as text, and its requirements. */
function readCapability(file: OsClaim, p: Parsed, h1: Heading | undefined): OsElement[] {
  const capability = file.capability!;
  const scan = scannerOf(file);
  const requirements = requirementsIn(file, p, 0, p.lineCount, 'current');
  const skip = new Set<number>();
  for (const r of requirements) for (let l = r.lineStart; l < r.lineEnd; l++) skip.add(l);
  const purpose = section(p, /^Purpose$/i);
  const start = h1?.line ?? 0;
  const cap: OsElement = {
    id: capabilityId(capability),
    type: 'capability',
    header: capability,
    title: '',
    path: file.path,
    line: start + 1,
    lineStart: start,
    lineEnd: p.lineCount,
    text: purpose ? linesText(p, purpose.line + 1, purpose.end) : '',
    attributes: [],
    ...cited(citations(p, start, p.lineCount, scan, skip)),
  };
  return [cap, ...requirements];
}

/** The requirements (`### Requirement: <name>`) between lines `[from, to)`, with the scenarios in their text. */
function requirementsIn(
  file: OsClaim,
  p: Parsed,
  from: number,
  to: number,
  status: 'current' | 'proposed',
): OsElement[] {
  const capability = file.capability!;
  const scan = scannerOf(file);
  const out: OsElement[] = [];
  p.headings.forEach((h, i) => {
    const name = h.line >= from && h.line < to ? requirementName(h) : undefined;
    if (name === undefined) return;
    const end = Math.min(endOf(p, p.headings, i), to);
    out.push({
      id: requirementId(capability, name),
      type: 'requirement',
      // OpenSpec identifies a requirement by name: the name is the header, and the title does not repeat it (Req. 22.1).
      header: name,
      title: '',
      path: file.path,
      line: h.line + 1,
      lineStart: h.line,
      lineEnd: end,
      text: linesText(p, h.line + 1, end),
      attributes: [],
      ...cited(citations(p, h.line, end, scan)),
      status,
      parent: capabilityId(capability),
    });
  });
  return out;
}

/** The name of a `### Requirement: <name>` heading. */
function requirementName(h: Heading): string | undefined {
  const m = h.level === 3 ? REQUIREMENT.exec(h.text) : null;
  return m ? m[1]!.trim() : undefined;
}

/**
 * The scenarios written with a heading level other than 4, which OpenSpec would not recognise (Requirement 22.6):
 * they stay in the requirement's text anyway.
 */
function scenarios(file: OsClaim, p: Parsed, warnings: Warning[]) {
  for (const h of p.headings) {
    const m = h.level !== 4 ? SCENARIO.exec(h.text) : null;
    if (!m) continue;
    warnings.push({
      kind: 'wrong-scenario-level',
      format: true,
      params: { name: m[1]!.trim(), level: h.level },
      path: file.path,
      line: h.line + 1,
    });
  }
}

/**
 * The change, from its proposal: the title without `Proposal:` or `Change:`, if the proposal has its own (not the one
 * of OpenSpec's template), the text and the citations.
 */
export function readProposal(
  file: OsClaim,
  p: Parsed,
  h1: Heading | undefined,
  own: Heading | undefined,
): OsElement {
  const change = file.change!;
  const references = citations(p, 0, p.lineCount, scannerOf(file));
  return {
    id: changeId(change.name),
    type: 'change',
    header: change.name,
    title: (own?.text ?? '').replace(PROPOSAL_PREFIX, '').trim(),
    path: file.path,
    line: (h1?.line ?? 0) + 1,
    lineStart: h1?.line ?? 0,
    lineEnd: p.lineCount,
    text: linesText(p, h1 ? h1.line + 1 : 0, p.lineCount),
    attributes: [],
    ...cited(references),
    change,
    ...(change.archived ? { status: 'archived' as const } : {}),
    ...(change.date ? { date: change.date } : {}),
  };
}

/** A level-2 section with the given title: the heading line and the line where it ends. */
function section(p: Parsed, title: RegExp): { line: number; end: number } | undefined {
  const i = p.headings.findIndex((h) => h.level === 2 && title.test(h.text));
  if (i < 0) return undefined;
  return { line: p.headings[i]!.line, end: endOf(p, p.headings, i) };
}

/**
 * The decisions of the `## Decisions` section of `design.md` (ADR-014 D2), in the forms of the shared kit: the level-3
 * headings, with the author's number if all of them write one (`### D1 — Title`), otherwise numbered in document
 * order; without headings, the items of the numbered lists or the section's text as a single decision.
 */
function readDesign(file: OsClaim, p: Parsed, warnings: Warning[]): OsElement[] {
  const s = section(p, /^Decisions$/i);
  if (!s) return [];
  const change = file.change!;
  const scan = scannerOf(file);
  const headings = p.headings.filter((h) => h.level === 3 && h.line > s.line && h.line < s.end);
  const endIn = (h: Heading) => Math.min(endOf(p, p.headings, p.headings.indexOf(h)), s.end);
  const numbered = headings.map((h) => decisionTitle(h.text));
  const authored = headings.length > 0 && numbered.every((d) => d !== undefined);

  let parts: DecisionPart[];
  if (authored) {
    parts = headings.map((h, i) =>
      headingDecision(h, numbered[i]!.number, numbered[i]!.title, endIn(h), numbered[i]!.suffix),
    );
  } else if (headings.length) {
    parts = headings.map((h, i) =>
      headingDecision(h, i + 1, h.text.replace(/^Decision:\s*/i, ''), endIn(h)),
    );
  } else {
    parts = bodyDecisions(
      p,
      { lineStart: s.line, lineEnd: s.end },
      (after, line) =>
        warnings.push({
          kind: 'discontinuous-list',
          params: { after },
          path: file.path,
          line,
          element: changeId(change.name),
        }),
      'shown',
    );
    // Free text (the decision that starts from the section heading) is a decision only if it has text: a code block
    // alone is not.
    const free = parts.length === 1 && parts[0]!.lineStart === s.line;
    if (free && !parts[0]!.summary) parts = [];
  }

  const out: OsElement[] = [];
  const seen = new Set<string>();
  for (const d of parts) {
    const label = decisionLabel(d);
    const id = decisionId(change.name, label);
    if (seen.has(label)) {
      warnings.push({
        kind: 'duplicate-decision',
        params: { id: `${change.name}/${label}` },
        path: file.path,
        line: d.line,
        element: id,
      });
      continue;
    }
    seen.add(label);
    out.push({
      id,
      type: 'design-decision',
      // The author's number, as for an ADR's decision; otherwise the title, or the start of the text
      // (Requirement 22.1).
      header: authored ? label : d.title || d.summary || label,
      title: authored ? d.title : '',
      ...(d.summary ? { summary: d.summary } : {}),
      path: file.path,
      line: d.line,
      lineStart: d.lineStart,
      lineEnd: d.lineEnd,
      text: linesText(p, d.textStart, d.lineEnd),
      attributes: [],
      ...cited(citations(p, d.lineStart, d.lineEnd, scan)),
      parent: changeId(change.name),
      change,
    });
  }
  return out;
}

/**
 * A delta of a change in progress (ADR-014 D5): the requirements of each operation section, the `FROM`/`TO` pairs of
 * the renames and the purpose. Added requirements are elements of their capability, proposed (ADR-014 D6); modified
 * ones give the proposed text. The deltas of an archived change are already applied to the specs and are not read
 * (ADR-014 D4).
 */
function readDelta(
  file: OsClaim,
  p: Parsed,
  warnings: Warning[],
): { deltas: Delta[]; elements: OsElement[]; purpose?: Purpose } {
  const sections = p.headings.flatMap((h, i) => {
    const m = h.level === 2 ? OPERATION.exec(h.text) : null;
    if (!m) return [];
    return [
      { operation: m[1]!.toUpperCase() as Operation, line: h.line, end: endOf(p, p.headings, i) },
    ];
  });

  // A requirement outside the operation sections does not say what to do (Requirement 22.6).
  for (const h of p.headings) {
    const name = requirementName(h);
    if (name === undefined || sections.some((s) => h.line > s.line && h.line < s.end)) continue;
    warnings.push({
      kind: 'requirement-outside-operation',
      format: true,
      params: { name },
      path: file.path,
      line: h.line + 1,
    });
  }

  // Renames before the other operations, wherever they are written: a `MODIFIED` or `REMOVED` with the new name
  // touches the requirement with its current name (ADR-014 D5).
  const deltas = sections
    .filter((s) => s.operation === 'RENAMED')
    .flatMap((s) => renames(file, p, s.line, s.end, warnings));
  const renamed = new Map(deltas.map((d) => [d.target, d]));
  const elements: OsElement[] = [];
  for (const { operation, line, end } of sections) {
    if (operation === 'RENAMED') continue;
    for (const r of requirementsIn(file, p, line, end, 'proposed')) {
      const before = operation === 'ADDED' ? undefined : renamed.get(r.id);
      deltas.push({
        operation,
        target: before?.from ?? r.id,
        name: before?.name ?? r.header,
        line: r.line,
        lineStart: r.lineStart,
        lineEnd: r.lineEnd,
      });
      if (operation === 'ADDED') elements.push(r);
    }
  }
  deltas.sort((a, b) => a.line - b.line);

  const s = section(p, /^Purpose$/i);
  const purpose = s && {
    line: s.line + 1,
    lineStart: s.line,
    lineEnd: s.end,
    text: linesText(p, s.line + 1, s.end),
  };
  return { deltas, elements, ...(purpose?.text ? { purpose } : {}) };
}

/**
 * The renames of a `RENAMED` section: each `FROM` with the `TO` that follows it. A `FROM` without `TO`, or a `TO`
 * without `FROM`, is an incomplete rename (Requirement 22.6).
 */
function renames(file: OsClaim, p: Parsed, from: number, to: number, warnings: Warning[]): Delta[] {
  const capability = file.capability!;
  const out: Delta[] = [];
  const incomplete = (missing: 'from' | 'to', name: string, line: number) =>
    warnings.push({
      kind: 'incomplete-rename',
      format: true,
      params: { missing, name },
      path: file.path,
      line,
    });
  let pending: { name: string; line: number } | undefined;
  for (const t of p.tokens) {
    if (t.type !== 'inline' || !t.map || t.map[0] <= from || t.map[0] >= to) continue;
    const m = RENAME.exec(plainText(t));
    if (!m) continue;
    const line = t.map[0] + 1;
    if (m[1]!.toUpperCase() === 'FROM') {
      if (pending) incomplete('to', pending.name, pending.line);
      pending = { name: m[2]!, line };
    } else if (pending) {
      out.push({
        operation: 'RENAMED',
        target: requirementId(capability, m[2]!),
        from: requirementId(capability, pending.name),
        name: pending.name,
        line: pending.line,
      });
      pending = undefined;
    } else incomplete('from', m[2]!, line);
  }
  if (pending) incomplete('to', pending.name, pending.line);
  return out;
}
