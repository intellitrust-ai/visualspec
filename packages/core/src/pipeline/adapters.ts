import type { FormatAdapter } from '../formats/adapter';
import type { ProjectContent, ResolvedProject } from '../model/types';

/** L'adattatore che ha letto un progetto, e i file che ha rivendicato. */
interface Bound {
  adapter: FormatAdapter | undefined;
  claimed: ReadonlySet<string>;
}

/** L'adattatore che ha letto ciascun progetto: i passi successivi lo ritrovano dal contenuto. */
const bound = new WeakMap<ProjectContent, Bound>();

export function bindAdapter(content: ProjectContent, adapter: FormatAdapter | undefined): void {
  const claimed = new Set(content.files.filter((f) => f.format !== undefined).map((f) => f.path));
  bound.set(content, { adapter, claimed });
}

/**
 * Il legame è con l'oggetto restituito da `readProject`: una copia del contenuto non ce l'ha, e allora è un errore, non
 * un ripiego su un formato predefinito, che leggerebbe gli elementi di un altro formato senza accorgersene.
 */
function boundOf(project: ProjectContent | ResolvedProject): Bound {
  const content = 'content' in project ? project.content : project;
  const b = bound.get(content);
  if (!b) throw new Error('Progetto senza adattatore: il contenuto non viene da readProject.');
  return b;
}

/**
 * L'adattatore del progetto (ADR-012 D4); `undefined` se il progetto aspetta che l'utente scelga il formato, e non è
 * stato letto.
 */
export const adapterOf = (project: ProjectContent | ResolvedProject): FormatAdapter | undefined =>
  boundOf(project).adapter;

/** L'adattatore, se ha rivendicato il file; `undefined` per un documento markdown qualsiasi o un altro file. */
export const adapterAt = (
  project: ProjectContent | ResolvedProject,
  path: string,
): FormatAdapter | undefined => {
  const b = boundOf(project);
  return b.claimed.has(path) ? b.adapter : undefined;
};

/**
 * L'adattatore che riconosce i riferimenti in un documento: quello del progetto, se il documento sta nella cartella
 * del formato (un documento markdown qualsiasi accanto ai documenti del formato ne usa le forme).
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
