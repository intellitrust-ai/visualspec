import type { FormatAdapter } from '../formats/adapter';
import type { ProjectContent, ResolvedProject } from '../model/types';

/** The adapter that read a project, and the files it claimed. */
interface Bound {
  adapter: FormatAdapter | undefined;
  claimed: ReadonlySet<string>;
}

/** The adapter that read each project: the next steps find it again from the content. */
const bound = new WeakMap<ProjectContent, Bound>();

export function bindAdapter(content: ProjectContent, adapter: FormatAdapter | undefined): void {
  const claimed = new Set(content.files.filter((f) => f.format !== undefined).map((f) => f.path));
  bound.set(content, { adapter, claimed });
}

/**
 * The bond is with the object returned by `readProject`: a copy of the content does not have it, and then it is an
 * error, not a fallback to a default format, which would read another format's elements without noticing.
 */
function boundOf(project: ProjectContent | ResolvedProject): Bound {
  const content = 'content' in project ? project.content : project;
  const b = bound.get(content);
  if (!b)
    throw new Error('Project without an adapter: the content does not come from readProject.');
  return b;
}

/**
 * The project's adapter (ADR-012 D4); `undefined` if the project waits for the user to choose the format, and was not
 * read.
 */
export const adapterOf = (project: ProjectContent | ResolvedProject): FormatAdapter | undefined =>
  boundOf(project).adapter;

/** The adapter, if it claimed the file; `undefined` for any markdown document or another file. */
export const adapterAt = (
  project: ProjectContent | ResolvedProject,
  path: string,
): FormatAdapter | undefined => {
  const b = boundOf(project);
  return b.claimed.has(path) ? b.adapter : undefined;
};

/**
 * The adapter that recognises references in a document: the project's, if the document is in the format folder (any
 * markdown document beside the format's documents uses its forms).
 */
export function adapterFor(
  project: ProjectContent | ResolvedProject,
  path: string,
): FormatAdapter | undefined {
  const content = 'content' in project ? project.content : project;
  const root = content.format?.root;
  if (root === undefined) return undefined;
  return root === '' || path.startsWith(`${root}/`) ? adapterOf(project) : undefined;
}
