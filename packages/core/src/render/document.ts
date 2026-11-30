import type { DetailAttribute, DiagramBlock, DocumentResponse } from '@visualspec/protocol';
import { isDiagramFence } from '../diagrams';
import { HTML_ENV, type HtmlEnv } from '../html';
import { attributeBlock } from '../kit/attributes';
import { parseDocument } from '../kit/parse';
import type { DocumentContent, Element, ResolvedProject } from '../model/types';
import type { LineScanner } from '../kit/inline';
import { fileLink, splitFileLink } from '../kit/links';
import { adapterAt, adapterFor } from '../pipeline/adapters';
import { renderInline, renderMarkdown, type RenderOptions } from './html';

/**
 * Il documento in HTML per la vista documento (Requisito 4.3; ADR-006 D2). `undefined` se il percorso non è un
 * documento markdown del progetto.
 */
export function renderDocument(
  project: ResolvedProject,
  path: string,
  text: string,
): DocumentResponse | undefined {
  const options = renderOptions(project, path);
  if (!options) return undefined;
  const elementsAt = new Map<number, string>();
  for (const e of indexOf(project).documents.get(path)?.elements ?? []) {
    if (project.elements.get(e.id) === e) elementsAt.set(e.lineStart, e.id);
  }
  return { path, ...renderMarkdown(text, { ...options, elementsAt, lines: true }) };
}

/**
 * Il testo di un elemento in HTML, senza il titolo e senza il blocco di attributi, per il pannello di dettaglio
 * (Requisito 10). `text` è il testo del documento che contiene l'elemento.
 */
export function renderElement(
  project: ResolvedProject,
  e: Element,
  text: string,
): { html: string; diagrams: DiagramBlock[]; attributes: DetailAttribute[] } {
  const options = renderOptions(project, e.path);
  if (!options) return { html: '', diagrams: [], attributes: [] };
  const p = parseDocument(text);
  const heading = p.headings.find((h) => h.line === e.lineStart);
  let start = e.lineStart;
  if (heading) {
    const block = attributeBlock(p, heading, options.scanAt(heading.line));
    start = Math.max(heading.line, ...block.lines) + 1;
  }
  const lines = p.lines.slice(start, e.lineEnd);
  // Una decisione scritta come voce di un elenco numerato (format-archcentric.md, sezione 4.4): il suo testo è il contenuto della
  // voce, senza il numero, che il titolo dell'elemento già indica.
  if (!heading && e.role === 'decision') unwrapListItem(lines);
  const diagramOffset = p.tokens.filter((t) => isDiagramFence(t) && t.map![0] < start).length;
  const body = renderMarkdown(lines.join('\n'), {
    ...options,
    scanAt: (line) => options.scanAt(line + start),
    diagramOffset,
    outsideTags: openHtmlTags(p.lines.slice(0, start).join('\n')),
  });
  const attributes = e.attributes.map((a) => ({
    name: a.name,
    value: a.value,
    html: renderInline(a.value, options.scanAt(a.line - 1), options),
  }));
  return { ...body, attributes };
}

/**
 * I tag HTML di blocco ancora aperti alla fine di `text` (ADR-006 D6): l'elemento che segue è scritto dentro di essi,
 * e il suo estratto ne contiene le chiusure ma non le aperture.
 */
function openHtmlTags(text: string): string[] {
  const env: HtmlEnv = {};
  parseDocument(text, { [HTML_ENV]: env });
  return env.open ?? [];
}

/** Il numero e il rientro di una voce di elenco numerato: `1. `, `  2) `. */
const LIST_MARKER = /^(\s{0,3}\d{1,9}[.)])(\s+|$)/;

/** Toglie il numero dalla prima riga di una voce di elenco e il rientro corrispondente dalle righe che la continuano. */
function unwrapListItem(lines: string[]) {
  const m = LIST_MARKER.exec(lines[0] ?? '');
  if (!m) return;
  // Con più di quattro spazi dopo il numero il contenuto è rientrato di uno solo (CommonMark, voci di elenco).
  const width = m[1]!.length + (m[2]!.length > 4 || m[2]!.length === 0 ? 1 : m[2]!.length);
  lines[0] = lines[0]!.slice(m[0].length);
  for (let i = 1; i < lines.length; i++) {
    const indent = /^ */.exec(lines[i]!)![0].length;
    lines[i] = lines[i]!.slice(Math.min(indent, width));
  }
}

/** Indici di un progetto risolto per il rendering, calcolati una volta per progetto. */
interface RenderIndex {
  paths: ReadonlySet<string>;
  documents: Map<string, DocumentContent>;
}

const indexes = new WeakMap<ResolvedProject, RenderIndex>();

function indexOf(project: ResolvedProject): RenderIndex {
  let index = indexes.get(project);
  if (!index) {
    index = {
      paths: new Set(project.content.files.map((f) => f.path)),
      documents: new Map(project.content.documents.map((d) => [d.path, d])),
    };
    indexes.set(project, index);
  }
  return index;
}

/** Nessun riferimento: un documento fuori dalle cartelle dei formati attivi ha solo i link tra formati. */
const NO_REFERENCES: LineScanner = { identifiers: () => [], link: () => undefined };

/**
 * Le opzioni di rendering di un documento del progetto; `undefined` se non è un documento markdown. I riferimenti si
 * riconoscono come nella lettura: con il formato del documento, e i link ai file di un altro formato con l'indice dei
 * percorsi (ADR-012 D5).
 */
function renderOptions(project: ResolvedProject, path: string): RenderOptions | undefined {
  const index = indexOf(project);
  const document = index.documents.get(path);
  if (!document) return undefined;
  const adapter = adapterFor(project, path);
  const scanner = adapter?.references(document, project.content);
  const located = (href: string): string | undefined => {
    const file = fileLink(path, href);
    if (file === undefined) return undefined;
    const target = splitFileLink(file);
    const owner = adapterAt(project, target.path);
    return owner && owner !== adapter
      ? owner.locate(target.path, target.anchor, project.content)
      : undefined;
  };
  return {
    path,
    scanAt: (line) => {
      const own = scanner?.at(line) ?? NO_REFERENCES;
      return { ...own, link: (href) => own.link(href) ?? located(href) };
    },
    exists: (id) => project.elements.has(id),
    files: index.paths,
  };
}
