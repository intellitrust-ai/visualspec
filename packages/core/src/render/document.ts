import type { DetailAttribute, DiagramBlock, DocumentResponse } from '@visualspec/protocol';
import { isDiagramFence } from '../diagrams';
import { HTML_ENV, type HtmlEnv } from '../html';
import { attributeBlock } from '../kit/attributes';
import { parseDocument } from '../kit/parse';
import type { DocumentContent, Element, ResolvedProject } from '../model/types';
import type { LineScanner } from '../kit/inline';
import { adapterFor } from '../pipeline/adapters';
import { structureOf } from '../pipeline/structure';
import { renderInline, renderMarkdown, type RenderOptions } from './html';

/**
 * The document in HTML for the document view (Requirement 4.3; ADR-006 D2). `undefined` if the path is not a markdown
 * document of the project.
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
 * The text of an element in HTML, without the heading and the attribute block, for the detail panel
 * (Requirement 10). `text` is the text of the document holding the element.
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
  // A decision written as an item of a numbered list (format-archcentric.md, section 4.4): its text is the item's
  // content, without the number, which the element's title already gives.
  if (!heading && structureOf(project).isPart(e)) unwrapListItem(lines);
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
 * The block HTML tags still open at the end of `text` (ADR-006 D6): the following element is written inside them,
 * and its excerpt holds their closes but not their openings.
 */
function openHtmlTags(text: string): string[] {
  const env: HtmlEnv = {};
  parseDocument(text, { [HTML_ENV]: env });
  return env.open ?? [];
}

/** The number and indentation of a numbered list item: `1. `, `  2) `. */
const LIST_MARKER = /^(\s{0,3}\d{1,9}[.)])(\s+|$)/;

/** Removes the number from a list item's first line and the matching indentation from the lines continuing it. */
function unwrapListItem(lines: string[]) {
  const m = LIST_MARKER.exec(lines[0] ?? '');
  if (!m) return;
  // With more than four spaces after the number the content is indented by one only (CommonMark, list items).
  const width = m[1]!.length + (m[2]!.length > 4 || m[2]!.length === 0 ? 1 : m[2]!.length);
  lines[0] = lines[0]!.slice(m[0].length);
  for (let i = 1; i < lines.length; i++) {
    const indent = /^ */.exec(lines[i]!)![0].length;
    lines[i] = lines[i]!.slice(Math.min(indent, width));
  }
}

/** Indexes of a resolved project for rendering, computed once per project. */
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

/** No references: a document outside the format folder. */
const NO_REFERENCES: LineScanner = { identifiers: () => [], link: () => undefined };

/**
 * The rendering options of a project document; `undefined` if it is not a markdown document. References are
 * recognised as in reading, with the project's format.
 */
function renderOptions(project: ResolvedProject, path: string): RenderOptions | undefined {
  const index = indexOf(project);
  const document = index.documents.get(path);
  if (!document) return undefined;
  const adapter = adapterFor(project, path);
  const scanner = adapter?.references(document, project.content);
  return {
    path,
    scanAt: (line) => scanner?.at(line) ?? NO_REFERENCES,
    exists: (id) => project.elements.has(id),
    files: index.paths,
  };
}
