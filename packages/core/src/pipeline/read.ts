import type { FormatAdapter } from '../formats/adapter';
import {
  detectFormat,
  specRootOf,
  topFolders,
  underRoot,
  type Detection,
  type DetectOptions,
} from '../formats/select';
import { DEFAULT_ADAPTER } from '../formats/index';
import { parseDocument, type Parsed } from '../kit/parse';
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
 * Riconosce i file del progetto (format-archcentric.md, sezione 1; Requisito 8.1; ADR-012 D4). Riceve tutti i percorsi
 * del progetto, relativi alla sua cartella e separati da `/`, e restituisce quelli della cartella del formato (i
 * documenti che il formato rivendica, gli altri documenti markdown, i diagrammi) e il file di layout, nella cartella
 * delle specifiche. Cartelle e file nascosti e le dipendenze restano fuori. Senza adattatore (il formato è da
 * scegliere) la cartella è quella delle specifiche e nessun file è rivendicato.
 */
export function discoverFiles(
  paths: string[],
  adapter: FormatAdapter | undefined = DEFAULT_ADAPTER,
  specRoot = specRootOf(paths),
): { specRoot: string; files: FileClaim[] } {
  const root = adapter?.root(specRoot, topFolders(paths)) ?? specRoot;
  const files: FileClaim[] = [];
  for (const path of [...paths].sort()) {
    const own = underRoot(path, root);
    if (underRoot(path, specRoot)?.toLowerCase() === 'visualspec.layout') {
      files.push({ path, kind: 'layout' });
      continue;
    }
    if (own === undefined) continue;
    const lower = path.toLowerCase();
    if (lower.endsWith('.mermaid')) files.push({ path, kind: 'diagram' });
    else if (lower.endsWith('.md')) {
      const c = adapter?.claim(own);
      files.push({ path, ...(c ? { ...c, format: adapter!.id } : { kind: 'markdown' }) });
    }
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
  parse: (text: string) => Parsed = parseDocument,
): DocumentContent {
  const warnings: Warning[] = [];
  try {
    const p = parse(text);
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
 * Legge il progetto: riconosce i file, legge ogni documento con il formato del progetto, poi l'adattatore lega i suoi
 * documenti (duplicati, contenitori, avvisi di assenza). Senza adattatore indicato si usa quello riconosciuto (ADR-012
 * D4), senza impostazioni. `specRoot` è la cartella delle specifiche, se chi elenca i file la conosce
 * (format-archcentric.md, sezione 1); senza, si ricava dai percorsi.
 */
export function readProject(
  input: ProjectFile[],
  adapter?: FormatAdapter,
  specRoot?: string,
): ProjectContent {
  if (adapter) return readWith(input, adapter, parseDocument, specRoot);
  return detectAndRead(input, specRoot === undefined ? {} : { specRoot }).content;
}

/**
 * Riconosce il formato del progetto (ADR-012 D4) e lo legge; con un riconoscimento ambiguo, senza formato. Il
 * riconoscimento e la lettura analizzano ogni documento una volta sola.
 */
export function detectAndRead(
  input: ProjectFile[],
  options: DetectOptions = {},
): { detection: Detection; content: ProjectContent } {
  const texts = new Map(input.map((f) => [f.path, f.text]));
  const parsed = new Map<string, Parsed>();
  const parse = (text: string) => {
    let p = parsed.get(text);
    if (!p) parsed.set(text, (p = parseDocument(text)));
    return p;
  };
  const detection = detectFormat(
    {
      paths: input.map((f) => f.path),
      parse: (path) => {
        const text = texts.get(path);
        return text === undefined ? undefined : parse(text);
      },
    },
    options,
  );
  return { detection, content: readWith(input, detection.adapter, parse, options.specRoot) };
}

function readWith(
  input: ProjectFile[],
  adapter: FormatAdapter | undefined,
  parse: (text: string) => Parsed,
  knownRoot?: string,
): ProjectContent {
  const texts = new Map(input.map((f) => [f.path, f]));
  const { specRoot, files } = discoverFiles(
    input.map((f) => f.path),
    adapter,
    knownRoot,
  );
  const documents: DocumentContent[] = [];
  for (const f of files) {
    if (!isDocument(f)) continue;
    const file = texts.get(f.path);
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
    const doc = readDocument(f, file?.text ?? '', adapter ?? DEFAULT_ADAPTER, parse);
    if (file?.invalidEncoding) {
      doc.warnings.unshift({ kind: 'codifica-non-valida', params: {}, path: f.path });
    }
    documents.push(doc);
  }

  // L'adattatore lega i documenti che ha rivendicato.
  const linked = adapter
    ? adapter.link(documents.filter((d) => d.kind !== 'markdown'))
    : { elements: new Map(), warnings: [] };
  const content: ProjectContent = {
    specRoot,
    ...(adapter
      ? {
          format: {
            id: adapter.id,
            root: adapter.root(specRoot, topFolders(input.map((i) => i.path))),
          },
        }
      : {}),
    files,
    documents,
    elements: linked.elements,
    warnings: linked.warnings,
  };
  bindAdapter(content, adapter);
  return content;
}

/** Tutti gli avvisi del progetto: quelli dei documenti e quelli della lettura del progetto. */
export const allWarnings = (p: ProjectContent): Warning[] => [
  ...p.documents.flatMap((d) => d.warnings),
  ...p.warnings,
];
