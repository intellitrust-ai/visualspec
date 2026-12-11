import type { LineScanner } from '../../kit/inline';
import { relativeFile } from '../../kit/links';
import type { DocumentContent, Element, ProjectContent } from '../../model/types';
import type { ReferenceScanner } from '../adapter';
import { insideRoot, rootOfPath } from './discover';
import { capabilityId, normalizeName } from './ids';
import type { OsDocument } from './types';

/** Where a link is written: the document, its kind and its capability. */
type Where = Pick<OsDocument, 'path' | 'type' | 'capability'>;

/** The requirement anchors of each capability: by capability identifier, anchor → requirement. */
export type Anchors = ReadonlyMap<string, ReadonlyMap<string, string>>;

/** A capability spec, from the path relative to the format folder. */
const SPEC_FILE = /^specs\/(.+)\/spec\.md$/;

/**
 * The target of a link as written (ADR-014 D5): the capability if the link points to its `spec.md`, with the anchor
 * as is (`cap:<path>#<anchor>`), which `resolveTarget` maps to a requirement or to the capability. `from` is the
 * document the link is written in; an anchor alone points to the same capability.
 */
export function linkTarget(from: Where, href: string): string | undefined {
  const hash = href.indexOf('#');
  const anchor = hash < 0 ? '' : decoded(href.slice(hash + 1)).trim();
  let capability: string | undefined;
  if (href.startsWith('#')) {
    if (from.type !== 'capability') return undefined;
    capability = from.capability;
  } else {
    const file = relativeFile(from.path, href);
    const inside = file === undefined ? undefined : insideRoot(file, rootOfPath(from.path));
    capability = inside === undefined ? undefined : SPEC_FILE.exec(inside)?.[1];
  }
  if (capability === undefined) return undefined;
  const id = capabilityId(capability);
  return anchor ? `${id}#${anchor}` : id;
}

/**
 * The requirement named by the anchor of a written target (ADR-014 D5), if any; otherwise the capability. Other
 * targets stay as they are.
 */
export function resolveTarget(anchors: Anchors | undefined, target: string): string {
  const hash = target.indexOf('#');
  if (hash < 0) return target;
  const capability = target.slice(0, hash);
  const anchor = target.slice(hash + 1);
  const known = anchors?.get(capability);
  return known?.get(anchor.toLowerCase()) ?? known?.get(normalizeName(anchor)) ?? capability;
}

/**
 * The requirement anchors: the one GitHub gives the heading (`### Requirement: <name>`), then the one it would give
 * the name alone, then the normalised name. For equal anchors the earlier form counts, and between two requirements
 * the first.
 */
export function anchorIndex(elements: Iterable<Element>): Anchors {
  const requirements = [...elements].filter(
    (e) => e.type === 'requirement' && e.parent?.startsWith('cap:'),
  );
  const index = new Map<string, Map<string, string>>();
  const forms = [
    (e: Element) => githubSlug(`Requirement: ${e.header}`),
    (e: Element) => githubSlug(e.header),
    (e: Element) => normalizeName(e.header),
  ];
  for (const form of forms) {
    for (const e of requirements) {
      const anchors = index.get(e.parent!) ?? new Map<string, string>();
      index.set(e.parent!, anchors);
      const key = form(e);
      if (key && !anchors.has(key)) anchors.set(key, e.id);
    }
  }
  return index;
}

/** The anchor GitHub gives a heading: in lower case, without punctuation, with every space replaced by `-`. */
const githubSlug = (title: string) =>
  title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');

function decoded(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/**
 * OpenSpec has no identifiers to write in the text: references are only links (ADR-014 D5). Without `anchors` (when
 * reading a document, which does not see the others) targets stay as written.
 */
export const scannerOf = (where: Where, anchors?: Anchors): LineScanner => ({
  identifiers: () => [],
  link: (href) => {
    const target = linkTarget(where, href);
    return target === undefined || !anchors ? target : resolveTarget(anchors, target);
  },
});

/** The requirement anchors of a project, computed once for its elements. */
const anchorCache = new WeakMap<ReadonlyMap<string, Element>, Anchors>();

function anchorsOf(project: ProjectContent): Anchors {
  let anchors = anchorCache.get(project.elements);
  if (!anchors)
    anchorCache.set(project.elements, (anchors = anchorIndex(project.elements.values())));
  return anchors;
}

/** Reference recognition in a read document of the project: the same on every line. */
export function documentScanner(
  document: DocumentContent,
  project: ProjectContent,
): ReferenceScanner {
  const scanner = scannerOf(document as OsDocument, anchorsOf(project));
  return { at: () => scanner };
}
