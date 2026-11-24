import type { Token } from 'markdown-it';
import { citations } from '../../kit/attributes';
import { endOf, linesText, type Heading, type Parsed } from '../../kit/parse';
import { checkboxes } from '../../kit/tasks';
import { plainText } from '../../kit/text';
import type { FormatType } from '@visualspec/protocol';
import type { DocumentContent, RawReference, Warning } from '../../model/types';
import { capabilityId, changeId, decisionId, requirementId } from './ids';
import { scannerOf } from './references';
import type { Delta, Operation, OsClaim, OsDocument, OsElement } from './types';

const label = (it: string, en: string) => ({ it, en });

/** I tipi del formato (ADR-014 D2). */
export const FORMAT_TYPES = {
  capability: { id: 'capability', label: label('Capability', 'Capability') },
  requirement: { id: 'requirement', label: label('Requisito', 'Requirement') },
  change: { id: 'change', label: label('Change', 'Change') },
  decision: { id: 'design-decision', label: label('Decisione di design', 'Design decision') },
} satisfies Record<string, FormatType>;

const REQUIREMENT = /^Requirement:\s*(.+)$/i;
const OPERATION = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i;
const RENAME = /^(FROM|TO):\s*(?:#+\s*)?(?:Requirement:\s*)?(.+?)\s*$/i;

/**
 * Legge un documento del formato (ADR-006 D3; ADR-014 D2): funzione pura, che non vede gli altri documenti. Lo stato
 * che dipende dalla posizione del file è già qui (ADR-014 D6); quello che dipende da altri file (l'avanzamento di una
 * change) lo dà `link`.
 */
export function read(
  file: OsClaim,
  p: Parsed,
  warnings: Warning[],
): Omit<DocumentContent, 'warnings'> {
  void warnings; // gli avvisi del Requisito 22.6 arrivano con la tappa 5 di PLAN-2
  const h1 = p.headings.find((h) => h.level === 1);
  const doc: Omit<OsDocument, 'warnings'> = {
    path: file.path,
    kind: file.kind,
    type: file.type,
    ...(file.capability !== undefined ? { capability: file.capability } : {}),
    ...(file.change ? { change: file.change } : {}),
    ...(h1 ? { title: h1.text } : {}),
    elements: [],
  };
  switch (file.type) {
    case 'capability':
      doc.elements = readCapability(file, p, h1);
      break;
    case 'proposal':
      doc.elements = [readProposal(file, p, h1)];
      break;
    case 'design':
      doc.elements = readDesign(file, p);
      break;
    case 'tasks':
      doc.progress = checkboxes(p);
      break;
    case 'delta': {
      const r = readDelta(file, p);
      doc.deltas = r.deltas;
      doc.elements = r.elements;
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
function readCapability(file: OsClaim, p: Parsed, h1: Heading | undefined): OsElement[] {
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
    title: h1?.text ?? '',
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
    const m = h.level === 3 && h.line >= from && h.line < to ? REQUIREMENT.exec(h.text) : null;
    if (!m) return;
    const end = Math.min(endOf(p, p.headings, i), to);
    out.push({
      id: requirementId(capability, m[1]!),
      role: 'requisito',
      formatType: FORMAT_TYPES.requirement,
      // OpenSpec identifica un requisito per nome: il nome è l'intestazione, e il titolo non lo ripete (Req. 22.1).
      header: m[1]!.trim(),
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

/** La change, dalla sua proposta: il titolo senza `Change:`, il testo e le citazioni. */
export function readProposal(file: OsClaim, p: Parsed, h1: Heading | undefined): OsElement {
  const change = file.change!;
  const references = citations(p, 0, p.lineCount, scannerOf(file));
  return {
    id: changeId(change.name),
    role: 'cambiamento',
    formatType: FORMAT_TYPES.change,
    header: change.name,
    title: (h1?.text ?? '').replace(/^Change:\s*/i, ''),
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
 * Le decisioni della sezione `## Decisions` di `design.md` (ADR-014 D2): i titoli di livello 3, numerati nell'ordine
 * del documento; altrimenti le voci dell'elenco numerato; altrimenti il testo della sezione, come una sola decisione.
 */
function readDesign(file: OsClaim, p: Parsed): OsElement[] {
  const s = section(p, /^Decisions$/i);
  if (!s) return [];
  const change = file.change!;
  const scan = scannerOf(file);
  const decision = (
    n: number,
    at: number,
    end: number,
    textStart: number,
    title: string,
    summary?: string,
  ): OsElement => ({
    id: decisionId(change.name, n),
    role: 'decisione',
    formatType: FORMAT_TYPES.decision,
    // L'intestazione è il titolo, o l'inizio del testo se non ne ha uno (Requisito 22.1).
    header: title || (summary ?? ''),
    title: '',
    ...(summary ? { summary } : {}),
    path: file.path,
    line: at + 1,
    lineStart: at,
    lineEnd: end,
    text: linesText(p, textStart, end),
    attributes: [],
    ...cited(citations(p, at, end, scan)),
    parent: changeId(change.name),
    change,
  });

  const headings = p.headings.filter((h) => h.level === 3 && h.line > s.line && h.line < s.end);
  if (headings.length) {
    return headings.map((h, i) => {
      const end = Math.min(endOf(p, p.headings, p.headings.indexOf(h)), s.end);
      return decision(i + 1, h.line, end, h.line + 1, h.text.replace(/^Decision:\s*/i, ''));
    });
  }
  const inSection = (t: Token) => t.level === 0 && !!t.map && t.map[0] > s.line && t.map[0] < s.end;
  const list = p.tokens.findIndex((t) => t.type === 'ordered_list_open' && inSection(t));
  if (list >= 0) {
    const out: OsElement[] = [];
    for (let i = list + 1; i < p.tokens.length; i++) {
      const t = p.tokens[i]!;
      if (t.type === 'ordered_list_close' && t.level === 0) break;
      if (t.type !== 'list_item_open' || t.level !== 1 || !t.map) continue;
      const [start, end] = t.map;
      const text = summary(p.tokens[i + 2]);
      out.push(decision(out.length + 1, start, end, start, '', text));
    }
    return out;
  }
  const first = p.tokens.find(
    (t) => t.type === 'inline' && !!t.map && t.map[0] > s.line && t.map[0] < s.end,
  );
  if (!first) return [];
  return [decision(1, s.line, s.end, s.line + 1, '', summary(first))];
}

function summary(inline: Token | undefined): string | undefined {
  const t = plainText(inline);
  if (!t) return undefined;
  return t.length > 160 ? `${t.slice(0, 157).trimEnd()}…` : t;
}

/**
 * Una delta (ADR-014 D5): i requisiti di ogni sezione di operazione, e le coppie `FROM`/`TO` delle rinomine. I
 * requisiti aggiunti sono elementi della loro capability, proposti (ADR-014 D6). Le delta di una change archiviata
 * sono già applicate alle specifiche e non si leggono (ADR-014 D4).
 */
function readDelta(file: OsClaim, p: Parsed): { deltas: Delta[]; elements: OsElement[] } {
  if (file.change!.archived) return { deltas: [], elements: [] };
  const capability = file.capability!;
  const sections = p.headings.flatMap((h, i) => {
    const m = h.level === 2 ? OPERATION.exec(h.text) : null;
    if (!m) return [];
    return [
      { operation: m[1]!.toUpperCase() as Operation, line: h.line, end: endOf(p, p.headings, i) },
    ];
  });
  // Le rinomine prima delle altre operazioni, ovunque siano scritte: un `MODIFIED` o un `REMOVED` con il nome nuovo
  // tocca il requisito con il nome di adesso (ADR-014 D5).
  const deltas = sections
    .filter((s) => s.operation === 'RENAMED')
    .flatMap((s) => renames(p, capability, s.line, s.end));
  const renamed = new Map(deltas.map((d) => [d.target, d.from!]));
  const elements: OsElement[] = [];
  for (const { operation, line, end } of sections) {
    if (operation === 'RENAMED') continue;
    for (const r of requirementsIn(file, p, line, end, 'proposto')) {
      const target = operation === 'ADDED' ? r.id : (renamed.get(r.id) ?? r.id);
      deltas.push({ operation, target, line: r.line });
      if (operation === 'ADDED') elements.push(r);
    }
  }
  deltas.sort((a, b) => a.line - b.line);
  return { deltas, elements };
}

/** Le rinomine di una sezione `RENAMED`: ogni `FROM` con il `TO` che lo segue. */
function renames(p: Parsed, capability: string, from: number, to: number): Delta[] {
  const out: Delta[] = [];
  let pending: { name: string; line: number } | undefined;
  for (const t of p.tokens) {
    if (t.type !== 'inline' || !t.map || t.map[0] <= from || t.map[0] >= to) continue;
    const m = RENAME.exec(plainText(t));
    if (!m) continue;
    if (m[1]!.toUpperCase() === 'FROM') pending = { name: m[2]!, line: t.map[0] + 1 };
    else if (pending) {
      out.push({
        operation: 'RENAMED',
        target: requirementId(capability, m[2]!),
        from: requirementId(capability, pending.name),
        line: pending.line,
      });
      pending = undefined;
    }
  }
  return out;
}
