import { discoverFiles, readingOrder } from '../formats/architecture-centric/discover';
import { readDocument } from '../formats/architecture-centric/document';
import { isPrefix } from '../formats/architecture-centric/ids';
import type {
  DocumentContent,
  Element,
  ProjectContent,
  RequirementElement,
  Warning,
} from '../model/types';

export interface ProjectFile {
  /** Percorso relativo alla cartella del progetto, con `/`. */
  path: string;
  /** Testo del file; serve solo per i documenti markdown. */
  text?: string;
  /** Il file conteneva sequenze UTF-8 non valide, sostituite nel testo (ADR-006 D4). */
  invalidEncoding?: boolean;
  /**
   * Il file non si è potuto leggere: il codice dell'errore del sistema (es. `EACCES`), o il suo messaggio se non ha un
   * codice (ADR-006 D4). Il documento resta senza elementi.
   */
  unreadable?: string;
}

/** Tipi di file markdown che si leggono come documenti (format.md, sezione 1). */
export const READ_KINDS: ReadonlySet<string> = new Set([
  'requirements',
  'requirement-file',
  'decisions',
  'adr-file',
  'plan-file',
  'markdown',
]);

/**
 * Legge il progetto: riconosce i file, legge ogni documento, toglie i duplicati tra documenti (vale il primo
 * nell'ordine dei Requisiti 21.3, 21.4 e 21.7) e ricava la gerarchia dei requisiti (format.md, sezione 3.4).
 */
export function readProject(input: ProjectFile[]): ProjectContent {
  const { specRoot, files } = discoverFiles(input.map((f) => f.path));
  const inputs = new Map(input.map((f) => [f.path, f]));
  const documents: DocumentContent[] = [];
  for (const f of files) {
    if (!READ_KINDS.has(f.kind)) continue;
    const file = inputs.get(f.path);
    if (file?.unreadable !== undefined) {
      documents.push({
        path: f.path,
        kind: f.kind,
        elements: [],
        warnings: [
          {
            kind: 'file-non-leggibile',
            params: { reason: file.unreadable },
            path: f.path,
          },
        ],
      });
      continue;
    }
    const doc = readDocument(f, file?.text ?? '');
    if (file?.invalidEncoding) {
      doc.warnings.unshift({
        kind: 'codifica-non-valida',
        params: {},
        path: f.path,
      });
    }
    documents.push(doc);
  }

  const warnings: Warning[] = [];
  const elements = new Map<string, Element>();
  const rank = new Map(files.map((f) => [f.path, readingOrder(f)]));
  const ordered = [...documents].sort(
    (a, b) =>
      rank.get(a.path)! - rank.get(b.path)! || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
  );
  for (const d of ordered) {
    for (const e of d.elements) {
      const first = elements.get(e.id);
      if (!first) {
        elements.set(e.id, e);
        continue;
      }
      if (e.kind === 'decision') continue; // segnalato con il suo ADR
      const kind: 'requisito-duplicato' | 'adr-duplicato' | 'piano-duplicato' =
        e.kind === 'requirement'
          ? 'requisito-duplicato'
          : e.kind === 'adr'
            ? 'adr-duplicato'
            : 'piano-duplicato';
      warnings.push({
        kind,
        params: { id: e.id, first: { path: first.path, line: first.line } },
        path: e.path,
        line: e.line,
        element: e.id,
      });
    }
  }
  // Le decisioni di un ADR duplicato appartengono all'ADR scartato, anche nello stesso file: si tolgono anche loro.
  for (const [id, e] of elements) {
    if (e.kind !== 'decision') continue;
    const adr = elements.get(e.adr);
    const inAdr = adr?.path === e.path && e.lineStart >= adr.lineStart && e.lineEnd <= adr.lineEnd;
    if (!inAdr) elements.delete(id);
  }

  assignParents(elements);

  const all = [...elements.values()];
  if (!all.some((e) => e.kind === 'requirement')) {
    warnings.push({
      kind: 'requisiti-mancanti',
      params: {},
      path: '',
    });
  }
  if (!all.some((e) => e.kind === 'adr')) {
    warnings.push({
      kind: 'adr-mancanti',
      params: {},
      path: '',
    });
  }
  return { specRoot, files, documents, elements, warnings };
}

/** Il padre di un requisito è il requisito esistente con il prefisso di numero più lungo. */
function assignParents(elements: Map<string, Element>) {
  const reqs = [...elements.values()].filter(
    (e): e is RequirementElement => e.kind === 'requirement',
  );
  for (const r of reqs) {
    let parent: RequirementElement | undefined;
    for (const c of reqs) {
      if (isPrefix(c.number, r.number) && (!parent || c.number.length > parent.number.length))
        parent = c;
    }
    if (parent) r.parent = parent.id;
    else delete r.parent;
  }
}

/** Tutti gli avvisi del progetto: quelli dei documenti e quelli della lettura del progetto. */
export const allWarnings = (p: ProjectContent): Warning[] => [
  ...p.documents.flatMap((d) => d.warnings),
  ...p.warnings,
];
