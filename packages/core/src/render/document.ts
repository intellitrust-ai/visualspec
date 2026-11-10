import type { DetailAttribute, DiagramBlock, DocumentResponse } from '@visualspec/protocol';
import { findDiagramBlocks } from '../diagrams';
import { normalizeText } from '../markdown';
import type { RefContext } from '../read/references';
import { attributeBlock, parseDocument } from '../read/structure';
import type { DocumentRead, Element } from '../read/types';
import type { ResolvedProject } from '../resolve/types';
import { renderInline, renderMarkdown, type RenderOptions } from './html';

const MARKDOWN_KINDS = new Set([
  'requirements',
  'requirement-file',
  'decisions',
  'adr-file',
  'plan-file',
  'markdown',
]);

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
  for (const e of documentOf(project, path)?.elements ?? []) {
    if (project.elements.get(e.id) === e) elementsAt.set(e.lineStart, e.id);
  }
  return { path, ...renderMarkdown(text, { ...options, elementsAt }) };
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
    const block = attributeBlock(p, heading, options.ctxAt(heading.line));
    start = Math.max(heading.line, ...block.lines) + 1;
  }
  const lines = normalizeText(text).split('\n').slice(start, e.lineEnd);
  const diagramOffset = findDiagramBlocks(text).filter((b) => b.startLine < start).length;
  const body = renderMarkdown(lines.join('\n'), {
    ...options,
    ctxAt: (line) => options.ctxAt(line + start),
    diagramOffset,
  });
  const attributes = e.attributes.map((a) => ({
    name: a.name,
    value: a.value,
    html: renderInline(a.value, options.ctxAt(a.line - 1), options),
  }));
  return { ...body, attributes };
}

const documentOf = (project: ResolvedProject, path: string): DocumentRead | undefined =>
  project.read.documents.find((d) => d.path === path);

/** Le opzioni di rendering di un documento del progetto; `undefined` se non è un documento markdown. */
function renderOptions(project: ResolvedProject, path: string): RenderOptions | undefined {
  const file = project.read.files.find((f) => f.path === path);
  if (!file || !MARKDOWN_KINDS.has(file.kind)) return undefined;
  const fileKind = file.kind as RefContext['fileKind'];
  // `Dn` si risolve nell'ADR che contiene il testo (format.md, sezione 6.2): in `decisions.md` dipende dalla riga.
  const adrs = (documentOf(project, path)?.elements ?? []).filter((e) => e.kind === 'adr');
  const ctxAt = (line: number): RefContext => {
    if (file.kind === 'adr-file') return { fileKind, adr: file.number![0]!, path };
    const adr = adrs.find((a) => line >= a.lineStart && line < a.lineEnd);
    return adr?.kind === 'adr' ? { fileKind, adr: adr.number, path } : { fileKind, path };
  };
  return {
    path,
    ctxAt,
    exists: (id) => project.elements.has(id),
    files: new Set(project.read.files.map((f) => f.path)),
  };
}
