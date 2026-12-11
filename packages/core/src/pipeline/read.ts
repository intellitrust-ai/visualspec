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
  /** Path relative to the project folder, with `/`. */
  path: string;
  /** Text of the file; needed only for markdown documents. */
  text?: string;
  /** The file held invalid UTF-8 sequences, replaced in the text (ADR-006 D4). */
  invalidEncoding?: boolean;
  /**
   * The file could not be read: the system error code (e.g. `EACCES`), or its message if it has no code (ADR-006 D4).
   * The document stays without elements.
   */
  unreadable?: string;
}

/**
 * Recognises the project's files (format-archcentric.md, section 1; Requirement 8.1; ADR-012 D4). It receives all the
 * project's paths, relative to its folder and separated by `/`, and returns those of the format folder (the documents
 * the format claims, the other markdown documents, the diagrams). Hidden folders and files and dependencies stay out.
 * With `null` (the format is to be chosen) the folder is the spec folder and no file is claimed.
 */
export function discoverFiles(
  paths: string[],
  adapter: FormatAdapter | null = DEFAULT_ADAPTER,
  specRoot = specRootOf(paths),
): { specRoot: string; files: FileClaim[] } {
  const root = adapter?.root(specRoot, topFolders(paths)) ?? specRoot;
  const files: FileClaim[] = [];
  for (const path of [...paths].sort()) {
    const own = underRoot(path, root);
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

/** The file is read as a document: a document of the format or another markdown document. */
export const isDocument = (f: FileClaim) => f.kind !== 'diagram';

/**
 * Reads a document (ADR-006 D3): a pure function, which does not see the other documents and does not throw. A
 * document of the format is read by the adapter; another markdown document has only its title. Every anomaly becomes
 * a warning with path and line (Requirement 14).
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
    // It must not happen: if it does, the document does not block the rest of the project (Requirement 14), and the
    // warnings found before the error stay.
    warnings.push({
      kind: 'internal-error',
      params: { reason: (err as Error).message },
      path: file.path,
      line: 1,
    });
    return { path: file.path, kind: file.kind, elements: [], warnings };
  }
}

/**
 * Reads the project: recognises the files, reads each document with the project's format, then the adapter links its
 * documents (duplicates, containers, missing-element warnings). Without a given adapter the detected one is used
 * (ADR-012 D4), without settings. `specRoot` is the spec folder, if whoever lists the files knows it
 * (format-archcentric.md, section 1); without it, it is derived from the paths.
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
 * Detects the project's format (ADR-012 D4) and reads it; with an ambiguous detection, without a format. Detection
 * and reading parse each document only once.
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
    adapter ?? null,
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
        warnings: [{ kind: 'unreadable-file', params: { reason: file.unreadable }, path: f.path }],
      });
      continue;
    }
    const doc = readDocument(f, file?.text ?? '', adapter ?? DEFAULT_ADAPTER, parse);
    if (file?.invalidEncoding) {
      doc.warnings.unshift({ kind: 'invalid-encoding', params: {}, path: f.path });
    }
    documents.push(doc);
  }

  // The adapter links the documents it claimed.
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

/** All the project's warnings: those of the documents and those of reading the project. */
export const allWarnings = (p: ProjectContent): Warning[] => [
  ...p.documents.flatMap((d) => d.warnings),
  ...p.warnings,
];
