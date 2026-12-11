import type { FormatDescription } from '@visualspec/protocol';
import type { Element, ProjectContent, ResolvedProject } from '../model/types';
import { adapterOf } from './adapters';

/**
 * The format's structure (ADR-012 D2), from its description: which elements are parts of their container and which
 * types contain parts. The structure does not depend on the language.
 */
export interface Structure {
  /** The element is a part of its container. */
  isPart(e: Element): e is Element & { parent: string };
  /** Elements of this type contain parts. */
  hasParts(type: string): boolean;
  /** The types that can be parts, in any container. */
  partTypes: ReadonlySet<string>;
  /** The types of the external elements that, when an element of this type is internal, are shown on the container. */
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
