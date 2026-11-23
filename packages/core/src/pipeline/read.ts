import type { FormatAdapter } from '../formats/adapter';
import { DEFAULT_ADAPTER } from '../formats/index';
import { parseDocument } from '../kit/parse';
import type { DocumentContent, FileClaim, ProjectContent, Warning } from '../model/types';
import { bindAdapter } from './adapters';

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

/**
 * Riconosce i file del progetto (format.md, sezione 1; Requisito 8.1). Riceve tutti i percorsi del progetto, relativi
 * alla sua cartella e separati da `/`, e restituisce quelli della cartella delle specifiche: i documenti che il formato
 * rivendica, gli altri documenti markdown, i diagrammi e il file di layout. Cartelle e file nascosti e le dipendenze
 * restano fuori.
 */
export function discoverFiles(
  paths: string[],
  adapter: FormatAdapter = DEFAULT_ADAPTER,
): { specRoot: string; files: FileClaim[] } {
  const specRoot = paths.some((p) => p.startsWith('spec/')) ? 'spec' : '';
  const prefix = specRoot ? `${specRoot}/` : '';
  const files: FileClaim[] = [];
  for (const path of [...paths].sort()) {
    if (!path.startsWith(prefix)) continue;
    const rel = path.slice(prefix.length);
    const parts = rel.split('/');
    if (parts.some((p) => p.startsWith('.') || p === 'node_modules')) continue;
    const lower = rel.toLowerCase();
    if (lower.endsWith('.mermaid')) files.push({ path, kind: 'diagram' });
    else if (lower === 'visualspec.layout') files.push({ path, kind: 'layout' });
    else if (lower.endsWith('.md'))
      files.push({ path, ...(adapter.claim(rel) ?? { kind: 'markdown' }) });
  }
  return { specRoot, files };
}

/** Il file si legge come documento: un documento del formato o un altro documento markdown. */
export const isDocument = (f: FileClaim) => f.kind !== 'diagram' && f.kind !== 'layout';

/**
 * Legge un documento (ADR-006 D3): funzione pura, che non vede gli altri documenti e non lancia eccezioni. Un
 * documento del formato lo legge l'adattatore; un altro documento markdown ha solo il suo titolo. Ogni anomalia
 * diventa un avviso con il percorso e la riga (Requisito 14).
 */
export function readDocument(
  file: FileClaim,
  text: string,
  adapter: FormatAdapter = DEFAULT_ADAPTER,
): DocumentContent {
  const warnings: Warning[] = [];
  try {
    const p = parseDocument(text);
    if (file.kind !== 'markdown') return { ...adapter.read(file, p, warnings), warnings };
    const title = p.headings.find((h) => h.level === 1)?.text;
    return {
      path: file.path,
      kind: file.kind,
      ...(title ? { title } : {}),
      elements: [],
      warnings,
    };
  } catch (err) {
    // Non deve succedere: se succede, il documento non blocca il resto del progetto (Requisito 14), e gli avvisi
    // trovati prima dell'errore restano.
    warnings.push({
      kind: 'errore-interno',
      params: { reason: (err as Error).message },
      path: file.path,
      line: 1,
    });
    return { path: file.path, kind: file.kind, elements: [], warnings };
  }
}

/**
 * Legge il progetto: riconosce i file, legge ogni documento, poi l'adattatore lega i documenti tra loro (duplicati,
 * contenitori, avvisi di assenza).
 */
export function readProject(
  input: ProjectFile[],
  adapter: FormatAdapter = DEFAULT_ADAPTER,
): ProjectContent {
  const { specRoot, files } = discoverFiles(
    input.map((f) => f.path),
    adapter,
  );
  const inputs = new Map(input.map((f) => [f.path, f]));
  const documents: DocumentContent[] = [];
  for (const f of files) {
    if (!isDocument(f)) continue;
    const file = inputs.get(f.path);
    if (file?.unreadable !== undefined) {
      documents.push({
        path: f.path,
        kind: f.kind,
        elements: [],
        warnings: [
          { kind: 'file-non-leggibile', params: { reason: file.unreadable }, path: f.path },
        ],
      });
      continue;
    }
    const doc = readDocument(f, file?.text ?? '', adapter);
    if (file?.invalidEncoding) {
      doc.warnings.unshift({ kind: 'codifica-non-valida', params: {}, path: f.path });
    }
    documents.push(doc);
  }
  const { elements, warnings } = adapter.link(documents);
  const content: ProjectContent = { specRoot, files, documents, elements, warnings };
  bindAdapter(content, adapter);
  return content;
}

/** Tutti gli avvisi del progetto: quelli dei documenti e quelli della lettura del progetto. */
export const allWarnings = (p: ProjectContent): Warning[] => [
  ...p.documents.flatMap((d) => d.warnings),
  ...p.warnings,
];
