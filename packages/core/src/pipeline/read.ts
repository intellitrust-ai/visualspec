import type { FormatAdapter } from '../formats/adapter';
import {
  detectFormats,
  specRootOf,
  topFolders,
  underRoot,
  type ActiveFormat,
  type Detection,
  type DetectOptions,
} from '../formats/compose';
import { DEFAULT_ADAPTER } from '../formats/index';
import { splitFileLink } from '../kit/links';
import { parseDocument, type Parsed } from '../kit/parse';
import type {
  DocumentContent,
  Element,
  FileClaim,
  ProjectContent,
  RawReference,
  Warning,
} from '../model/types';
import { bindAdapters } from './adapters';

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

/** Gli adattatori attivi: un adattatore da solo serve tutte le sue categorie. */
const toActive = (formats: FormatAdapter | readonly ActiveFormat[]): readonly ActiveFormat[] =>
  'id' in formats ? [{ adapter: formats, categories: [...formats.categories] }] : formats;

/**
 * Riconosce i file del progetto (format-archcentric.md, sezione 1; Requisito 8.1; ADR-012 D3). Riceve tutti i percorsi del
 * progetto, relativi alla sua cartella e separati da `/`, e restituisce quelli della cartella delle specifiche e delle
 * cartelle degli adattatori attivi: i documenti che un formato rivendica, gli altri documenti markdown, i diagrammi e
 * il file di layout. Cartelle e file nascosti e le dipendenze restano fuori. Un file rivendicato da due formati è del
 * primo, nell'ordine delle categorie, con un avviso.
 */
export function discoverFiles(
  paths: string[],
  formats: FormatAdapter | readonly ActiveFormat[] = DEFAULT_ADAPTER,
  specRoot = specRootOf(paths),
): { specRoot: string; files: FileClaim[]; warnings: Warning[] } {
  const active = toActive(formats);
  const has = topFolders(paths);
  const roots = active.map((f) => ({ ...f, root: f.adapter.root(specRoot, has) }));
  const files: FileClaim[] = [];
  const warnings: Warning[] = [];
  for (const path of [...paths].sort()) {
    const rel = underRoot(path, specRoot);
    const own = roots.flatMap((f) => {
      const r = underRoot(path, f.root);
      return r === undefined ? [] : [{ ...f, rel: r }];
    });
    if (rel === undefined && !own.length) continue;
    const lower = path.toLowerCase();
    if (lower.endsWith('.mermaid')) files.push({ path, kind: 'diagram' });
    else if (rel?.toLowerCase() === 'visualspec.layout') files.push({ path, kind: 'layout' });
    else if (lower.endsWith('.md')) {
      const claims = own.flatMap((f) => {
        const c = f.adapter.claim(f.rel, new Set(f.categories));
        return c ? [{ ...c, format: f.adapter.id }] : [];
      });
      files.push({ path, ...(claims[0] ?? { kind: 'markdown' }) });
      if (claims.length > 1) {
        warnings.push({
          kind: 'file-di-due-formati',
          params: { first: claims[0]!.format, second: claims[1]!.format },
          path,
        });
      }
    }
  }
  return { specRoot, files, warnings };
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
 * Legge il progetto: riconosce i file, legge ogni documento con il suo formato, poi ogni adattatore lega i suoi
 * documenti (duplicati, contenitori, avvisi di assenza). Senza formati indicati si usano quelli riconosciuti (ADR-012
 * D4), senza impostazioni. `specRoot` è la cartella delle specifiche, se chi elenca i file la conosce (format-archcentric.md,
 * sezione 1); senza, si ricava dai percorsi.
 */
export function readProject(
  input: ProjectFile[],
  formats?: FormatAdapter | readonly ActiveFormat[],
  specRoot?: string,
): ProjectContent {
  if (formats) return readWith(input, toActive(formats), parseDocument, specRoot);
  return detectAndRead(input, specRoot === undefined ? {} : { specRoot }).content;
}

/**
 * Riconosce i formati del progetto (ADR-012 D4) e lo legge con quelli attivi; con un riconoscimento ambiguo, senza
 * formati. Il riconoscimento e la lettura analizzano ogni documento una volta sola.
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
  const detection = detectFormats(
    {
      paths: input.map((f) => f.path),
      parse: (path) => {
        const text = texts.get(path);
        return text === undefined ? undefined : parse(text);
      },
    },
    options,
  );
  return { detection, content: readWith(input, detection.active, parse, options.specRoot) };
}

function readWith(
  input: ProjectFile[],
  active: readonly ActiveFormat[],
  parse: (text: string) => Parsed,
  knownRoot?: string,
): ProjectContent {
  const texts = new Map(input.map((f) => [f.path, f]));
  const {
    specRoot,
    files,
    warnings: claimWarnings,
  } = discoverFiles(
    input.map((f) => f.path),
    active,
    knownRoot,
  );
  const byId = new Map(active.map((f) => [f.adapter.id, f.adapter]));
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
    const adapter = (f.format !== undefined && byId.get(f.format)) || DEFAULT_ADAPTER;
    const doc = readDocument(f, file?.text ?? '', adapter, parse);
    if (file?.invalidEncoding) {
      doc.warnings.unshift({ kind: 'codifica-non-valida', params: {}, path: f.path });
    }
    documents.push(doc);
  }

  // Un link per percorso resta un riferimento solo verso il file di un altro formato attivo (ADR-012 D5): gli altri
  // sono link a documenti, come in un progetto con un solo formato.
  const formatOf = new Map(files.map((f) => [f.path, f.format]));
  for (const d of documents) {
    const own = formatOf.get(d.path);
    const keep = (r: RawReference) => {
      if (!r.byPath) return true;
      const target = formatOf.get(splitFileLink(r.target).path);
      return target !== undefined && target !== own;
    };
    for (const e of d.elements) {
      e.references = e.references.filter(keep);
      for (const a of e.attributes) a.references = a.references.filter(keep);
    }
  }

  // Ogni formato lega i documenti che ha rivendicato; gli elementi si uniscono nell'ordine delle categorie, e tra due
  // formati con lo stesso identificatore vale il primo (ADR-012 D3).
  const elements = new Map<string, Element>();
  const warnings: Warning[] = [...claimWarnings];
  for (const { adapter, categories } of active) {
    const own = documents.filter((d) => formatOf.get(d.path) === adapter.id);
    const linked = adapter.link(own, new Set(categories));
    warnings.push(...linked.warnings);
    for (const [id, e] of linked.elements) {
      const first = elements.get(id);
      if (!first) elements.set(id, e);
      else {
        warnings.push({
          kind: 'elemento-duplicato',
          params: { id, first: { path: first.path, line: first.line } },
          path: e.path,
          line: e.line,
          element: id,
        });
      }
    }
  }
  const content: ProjectContent = {
    specRoot,
    formats: active.map((f) => ({
      id: f.adapter.id,
      categories: [...f.categories],
      root: f.adapter.root(specRoot, topFolders(input.map((i) => i.path))),
    })),
    files,
    documents,
    elements,
    warnings,
  };
  bindAdapters(
    content,
    active.map((f) => f.adapter),
  );
  return content;
}

/** Tutti gli avvisi del progetto: quelli dei documenti e quelli della lettura del progetto. */
export const allWarnings = (p: ProjectContent): Warning[] => [
  ...p.documents.flatMap((d) => d.warnings),
  ...p.warnings,
];
