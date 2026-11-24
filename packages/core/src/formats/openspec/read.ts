import { citations } from '../../kit/attributes';
import {
  bodyDecisions,
  decisionTitle,
  headingDecision,
  type DecisionPart,
} from '../../kit/decisions';
import { endOf, linesText, type Heading, type Parsed } from '../../kit/parse';
import { checkboxes } from '../../kit/tasks';
import { plainText } from '../../kit/text';
import type { FormatType } from '@visualspec/protocol';
import type { DocumentContent, RawReference, Warning } from '../../model/types';
import { capabilityId, changeId, decisionId, requirementId } from './ids';
import { scannerOf } from './references';
import type { Delta, Operation, OsClaim, OsDocument, OsElement, Purpose } from './types';

const label = (it: string, en: string) => ({ it, en });

/** I tipi del formato (ADR-014 D2). */
export const FORMAT_TYPES = {
  capability: { id: 'capability', label: label('Capability', 'Capability') },
  requirement: { id: 'requirement', label: label('Requisito', 'Requirement') },
  change: { id: 'change', label: label('Change', 'Change') },
  decision: { id: 'design-decision', label: label('Decisione di design', 'Design decision') },
} satisfies Record<string, FormatType>;

const REQUIREMENT = /^Requirement:\s*(.+)$/i;
const SCENARIO = /^Scenario:\s*(.*)$/i;
const OPERATION = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i;
const RENAME = /^(FROM|TO):\s*(?:#+\s*)?(?:Requirement:\s*)?(.+?)\s*$/i;
/** I titoli di livello 1 dei modelli di OpenSpec, che non sono titoli del documento (ADR-014 D2). */
const TEMPLATE_TITLE = /^(?:proposal|change|design|tasks|spec delta)$/i;
/** Il prefisso del titolo di una proposta. */
const PROPOSAL_PREFIX = /^(?:proposal|change)\s*:\s*/i;

/**
 * Legge un documento del formato (ADR-006 D3; ADR-014 D2): funzione pura, che non vede gli altri documenti. Lo stato
 * che dipende dalla posizione del file è già qui (ADR-014 D6); quello che dipende da altri file (l'avanzamento di una
 * change) lo dà `link`. Gli avvisi sono quelli del Requisito 22.6 che si vedono nel solo documento.
 */
export function read(
  file: OsClaim,
  p: Parsed,
  warnings: Warning[],
): Omit<DocumentContent, 'warnings'> {
  const h1 = p.headings.find((h) => h.level === 1);
  const own = h1 && !TEMPLATE_TITLE.test(h1.text) ? h1 : undefined;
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
      doc.elements = readCapability(file, p, h1, own);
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
      if (file.change!.archived) break;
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
 * Le citazioni di un elemento, come sono scritte: `link` ne ricava i riferimenti, con le ancore ricondotte ai requisiti
 * del progetto (ADR-014 D5).
 */
const cited = (references: RawReference[]) => ({ references, citations: references });

/** Una capability, con lo scopo come testo, e i suoi requisiti. */
function readCapability(
  file: OsClaim,
  p: Parsed,
  h1: Heading | undefined,
  own: Heading | undefined,
): OsElement[] {
  const capability = file.capability!;
  const scan = scannerOf(file);
  const requirements = requirementsIn(file, p, 0, p.lineCount, 'implementato');
  const skip = new Set<number>();
  for (const r of requirements) for (let l = r.lineStart; l < r.lineEnd; l++) skip.add(l);
  const purpose = section(p, /^Purpose$/i);
  const start = h1?.line ?? 0;
  const cap: OsElement = {
    id: capabilityId(capability),
    role: 'gruppo',
    formatType: FORMAT_TYPES.capability,
    header: capability,
    title: own?.text ?? '',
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

/** I requisiti (`### Requirement: <nome>`) tra le righe `[from, to)`, con gli scenari nel loro testo. */
function requirementsIn(
  file: OsClaim,
  p: Parsed,
  from: number,
  to: number,
  status: 'implementato' | 'proposto',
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
      role: 'requisito',
      formatType: FORMAT_TYPES.requirement,
      // OpenSpec identifica un requisito per nome: il nome è l'intestazione, e il titolo non lo ripete (Req. 22.1).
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

/** Il nome di un titolo `### Requirement: <nome>`. */
function requirementName(h: Heading): string | undefined {
  const m = h.level === 3 ? REQUIREMENT.exec(h.text) : null;
  return m ? m[1]!.trim() : undefined;
}

/**
 * Gli scenari scritti con un titolo di livello diverso da 4, che OpenSpec non riconoscerebbe (Requisito 22.6): restano
 * comunque nel testo del requisito.
 */
function scenarios(file: OsClaim, p: Parsed, warnings: Warning[]) {
  for (const h of p.headings) {
    const m = h.level !== 4 ? SCENARIO.exec(h.text) : null;
    if (!m) continue;
    warnings.push({
      kind: 'scenario-livello-errato',
      params: { name: m[1]!.trim(), level: h.level },
      path: file.path,
      line: h.line + 1,
    });
  }
}

/**
 * La change, dalla sua proposta: il titolo senza `Proposal:` o `Change:`, se la proposta ne ha uno proprio (non quello
 * del modello di OpenSpec), il testo e le citazioni.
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
    role: 'cambiamento',
    formatType: FORMAT_TYPES.change,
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
    ...(change.archived ? { status: 'implementato' as const } : {}),
    ...(change.date ? { date: change.date } : {}),
  };
}

/** Una sezione di livello 2 con il titolo indicato: la riga del titolo e quella in cui finisce. */
function section(p: Parsed, title: RegExp): { line: number; end: number } | undefined {
  const i = p.headings.findIndex((h) => h.level === 2 && title.test(h.text));
  if (i < 0) return undefined;
  return { line: p.headings[i]!.line, end: endOf(p, p.headings, i) };
}

/**
 * Le decisioni della sezione `## Decisions` di `design.md` (ADR-014 D2), nelle forme del kit comune: i titoli di
 * livello 3, con il numero dell'autore se tutti lo scrivono (`### D1 — Titolo`), altrimenti numerati nell'ordine del
 * documento; senza titoli, le voci degli elenchi numerati o il testo della sezione come una sola decisione.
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
      headingDecision(h, +numbered[i]!.number, numbered[i]!.title, endIn(h)),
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
          kind: 'elenco-non-continuo',
          params: { after },
          path: file.path,
          line,
          element: changeId(change.name),
        }),
      'shown',
    );
    // Il testo libero (la decisione che parte dal titolo della sezione) è una decisione solo se ha del testo: un
    // blocco di codice da solo non lo è.
    const free = parts.length === 1 && parts[0]!.lineStart === s.line;
    if (free && !parts[0]!.summary) parts = [];
  }

  const out: OsElement[] = [];
  const seen = new Set<number>();
  for (const d of parts) {
    const id = decisionId(change.name, d.number);
    if (seen.has(d.number)) {
      warnings.push({
        kind: 'decisione-duplicata',
        params: { id: `${change.name}/D${d.number}` },
        path: file.path,
        line: d.line,
        element: id,
      });
      continue;
    }
    seen.add(d.number);
    out.push({
      id,
      role: 'decisione',
      formatType: FORMAT_TYPES.decision,
      // Il numero dell'autore, come per la decisione di un ADR; altrimenti il titolo, o l'inizio del testo
      // (Requisito 22.1).
      header: authored ? `D${d.number}` : d.title || d.summary || `D${d.number}`,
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
 * Una delta di una change in corso (ADR-014 D5): i requisiti di ogni sezione di operazione, le coppie `FROM`/`TO` delle
 * rinomine e lo scopo. I requisiti aggiunti sono elementi della loro capability, proposti (ADR-014 D6); quelli
 * modificati danno il testo proposto. Le delta di una change archiviata sono già applicate alle specifiche e non si
 * leggono (ADR-014 D4).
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

  // Un requisito fuori dalle sezioni delle operazioni non dice cosa fare (Requisito 22.6).
  for (const h of p.headings) {
    const name = requirementName(h);
    if (name === undefined || sections.some((s) => h.line > s.line && h.line < s.end)) continue;
    warnings.push({
      kind: 'requisito-fuori-da-operazione',
      params: { name },
      path: file.path,
      line: h.line + 1,
    });
  }

  // Le rinomine prima delle altre operazioni, ovunque siano scritte: un `MODIFIED` o un `REMOVED` con il nome nuovo
  // tocca il requisito con il nome di adesso (ADR-014 D5).
  const deltas = sections
    .filter((s) => s.operation === 'RENAMED')
    .flatMap((s) => renames(file, p, s.line, s.end, warnings));
  const renamed = new Map(deltas.map((d) => [d.target, d]));
  const elements: OsElement[] = [];
  for (const { operation, line, end } of sections) {
    if (operation === 'RENAMED') continue;
    for (const r of requirementsIn(file, p, line, end, 'proposto')) {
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
 * Le rinomine di una sezione `RENAMED`: ogni `FROM` con il `TO` che lo segue. Un `FROM` senza `TO`, o un `TO` senza
 * `FROM`, è una rinomina incompleta (Requisito 22.6).
 */
function renames(file: OsClaim, p: Parsed, from: number, to: number, warnings: Warning[]): Delta[] {
  const capability = file.capability!;
  const out: Delta[] = [];
  const incomplete = (missing: 'from' | 'to', name: string, line: number) =>
    warnings.push({
      kind: 'rinomina-incompleta',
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
