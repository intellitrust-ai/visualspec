import type { LineScanner } from '../../kit/inline';
import { relativeFile } from '../../kit/links';
import type { DocumentContent, Element, ProjectContent } from '../../model/types';
import type { ReferenceScanner } from '../adapter';
import { claim, insideRoot, rootOfPath } from './discover';
import { capabilityId, changeId, normalizeName } from './ids';
import type { OsDocument } from './types';

/** Dove è scritto un link: il documento, il suo tipo e la sua capability. */
type Where = Pick<OsDocument, 'path' | 'type' | 'capability'>;

/** Le ancore dei requisiti di ogni capability: per l'identificatore della capability, ancora → requisito. */
export type Anchors = ReadonlyMap<string, ReadonlyMap<string, string>>;

/** Una spec di capability, dal percorso relativo alla cartella del formato. */
const SPEC_FILE = /^specs\/(.+)\/spec\.md$/;

/**
 * La destinazione di un link così come è scritta (ADR-014 D5): la capability se il link punta alla sua `spec.md`, con
 * l'ancora com'è (`cap:<path>#<ancora>`), che `resolveTarget` riconduce a un requisito o alla capability. `from` è il
 * documento in cui è scritto il link; un'ancora da sola indica la stessa capability.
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
 * Il requisito indicato dall'ancora di una destinazione scritta (ADR-014 D5), se c'è; altrimenti la capability. Le
 * altre destinazioni restano come sono.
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
 * Le ancore dei requisiti: quella che GitHub dà al titolo (`### Requirement: <nome>`), poi quella che darebbe al solo
 * nome, poi il nome normalizzato. A parità di ancora vale la forma che viene prima, e tra due requisiti il primo.
 */
export function anchorIndex(elements: Iterable<Element>): Anchors {
  const requirements = [...elements].filter(
    (e) => e.role === 'requirement' && e.parent?.startsWith('cap:'),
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

/** L'ancora che GitHub dà a un titolo: in minuscolo, senza punteggiatura, con ogni spazio sostituito da `-`. */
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
 * OpenSpec non ha identificatori da scrivere nel testo: i riferimenti sono solo link (ADR-014 D5). Senza `anchors`
 * (nella lettura di un documento, che non vede gli altri) le destinazioni restano come sono scritte.
 */
export const scannerOf = (where: Where, anchors?: Anchors): LineScanner => ({
  identifiers: () => [],
  link: (href) => {
    const target = linkTarget(where, href);
    return target === undefined || !anchors ? target : resolveTarget(anchors, target);
  },
  path: where.path,
});

/** Le ancore dei requisiti di un progetto, calcolate una volta per i suoi elementi. */
const anchorCache = new WeakMap<ReadonlyMap<string, Element>, Anchors>();

function anchorsOf(project: ProjectContent): Anchors {
  let anchors = anchorCache.get(project.elements);
  if (!anchors)
    anchorCache.set(project.elements, (anchors = anchorIndex(project.elements.values())));
  return anchors;
}

/** Il riconoscimento dei riferimenti in un documento letto del progetto: lo stesso in ogni riga. */
export function documentScanner(
  document: DocumentContent,
  project: ProjectContent,
): ReferenceScanner {
  const scanner = scannerOf(document as OsDocument, anchorsOf(project));
  return { at: () => scanner };
}

const ALL: ReadonlySet<'specifications'> = new Set(['specifications']);

/**
 * L'elemento indicato da un link scritto in un altro formato (ADR-012 D5; ADR-014 D5): la capability o il requisito
 * di una spec, come per i link di OpenSpec, oppure la change di un suo file.
 */
export function locate(path: string, anchor: string, project: ProjectContent): string | undefined {
  const root = project.formats.find((f) => f.id === 'openspec')?.root ?? rootOfPath(path);
  const inside = insideRoot(path, root);
  if (inside === undefined) return undefined;
  const spec = SPEC_FILE.exec(inside);
  let id: string | undefined;
  if (spec) {
    const capability = capabilityId(spec[1]!);
    id = anchor ? resolveTarget(anchorsOf(project), `${capability}#${anchor}`) : capability;
  } else {
    const change = claim(inside, ALL)?.change;
    if (change) id = changeId(change.name);
  }
  return id !== undefined && project.elements.has(id) ? id : undefined;
}
