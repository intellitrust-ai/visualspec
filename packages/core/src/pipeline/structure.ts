import type { FormatDescription } from '@visualspec/protocol';
import type { Element, ProjectContent, ResolvedProject } from '../model/types';
import { adapterOf } from './adapters';

/**
 * La struttura del formato (ADR-012 D2), dalla sua descrizione: quali elementi sono parti del loro contenitore e quali
 * tipi contengono parti. La struttura non dipende dalla lingua.
 */
export interface Structure {
  /** L'elemento è una parte del suo contenitore. */
  isPart(e: Element): e is Element & { parent: string };
  /** Gli elementi di questo tipo contengono parti. */
  hasParts(type: string): boolean;
  /** I tipi che possono essere parti, in qualunque contenitore. */
  partTypes: ReadonlySet<string>;
  /** I tipi degli elementi esterni che, quando un elemento di questo tipo è interno, si mostrano sul contenitore. */
  gathers(type: string): ReadonlySet<string>;
  description: FormatDescription | undefined;
}

const cache = new WeakMap<ProjectContent, Structure>();

export function structureOf(project: ProjectContent | ResolvedProject): Structure {
  const content = 'content' in project ? project.content : project;
  let s = cache.get(content);
  if (!s) cache.set(content, (s = build(content)));
  return s;
}

function build(content: ProjectContent): Structure {
  const description = adapterOf(content)?.describe('en');
  const parts = new Map<string, Set<string>>();
  for (const t of description?.types ?? []) {
    const own = new Set((t.contains ?? []).filter((c) => c.bond === 'part').map((c) => c.type));
    if (own.size) parts.set(t.id, own);
  }
  const partTypes = new Set([...parts.values()].flatMap((p) => [...p]));
  const gathered = new Map((description?.types ?? []).map((t) => [t.id, new Set(t.gathers)]));
  const none = new Set<string>();
  return {
    isPart: (e): e is Element & { parent: string } => {
      if (e.parent === undefined) return false;
      const parent = content.elements.get(e.parent);
      return !!parent && !!parts.get(parent.type)?.has(e.type);
    },
    hasParts: (type) => parts.has(type),
    partTypes,
    gathers: (type) => gathered.get(type) ?? none,
    description,
  };
}
