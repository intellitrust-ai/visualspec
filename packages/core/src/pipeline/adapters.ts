import type { FormatAdapter } from '../formats/adapter';
import type { ProjectContent, ResolvedProject } from '../model/types';

/** Gli adattatori attivi di un progetto letto, e quello di ciascun file rivendicato. */
interface Bound {
  adapters: readonly FormatAdapter[];
  byPath: ReadonlyMap<string, FormatAdapter>;
}

/** Gli adattatori che hanno letto ciascun progetto: i passi successivi li ritrovano dal contenuto. */
const bound = new WeakMap<ProjectContent, Bound>();

export function bindAdapters(content: ProjectContent, adapters: readonly FormatAdapter[]): void {
  const byId = new Map(adapters.map((a) => [a.id, a]));
  const byPath = new Map<string, FormatAdapter>();
  for (const f of content.files) {
    const a = f.format === undefined ? undefined : byId.get(f.format);
    if (a) byPath.set(f.path, a);
  }
  bound.set(content, { adapters, byPath });
}

/**
 * Il legame è con l'oggetto restituito da `readProject`: una copia del contenuto non ce l'ha, e allora è un errore, non
 * un ripiego su un formato predefinito, che leggerebbe gli elementi di un altro formato senza accorgersene.
 */
function boundOf(project: ProjectContent | ResolvedProject): Bound {
  const content = 'content' in project ? project.content : project;
  const b = bound.get(content);
  if (!b) throw new Error('Progetto senza adattatori: il contenuto non viene da readProject.');
  return b;
}

/** Gli adattatori attivi di un progetto letto o risolto, nell'ordine delle categorie. */
export const adaptersOf = (project: ProjectContent | ResolvedProject): readonly FormatAdapter[] =>
  boundOf(project).adapters;

/** L'adattatore che ha rivendicato un file; `undefined` per un documento markdown qualsiasi o un altro file. */
export const adapterAt = (
  project: ProjectContent | ResolvedProject,
  path: string,
): FormatAdapter | undefined => boundOf(project).byPath.get(path);

/**
 * L'adattatore che riconosce i riferimenti in un documento: quello che lo ha rivendicato, oppure, per un documento
 * markdown qualsiasi, quello attivo la cui cartella lo contiene più da vicino (ADR-012 D5: le forme testuali valgono
 * nei file del loro formato).
 */
export function adapterFor(
  project: ProjectContent | ResolvedProject,
  path: string,
): FormatAdapter | undefined {
  const own = adapterAt(project, path);
  if (own) return own;
  const content = 'content' in project ? project.content : project;
  let best: { adapter: FormatAdapter; root: string } | undefined;
  for (const f of content.formats) {
    const inside = f.root === '' || path.startsWith(`${f.root}/`);
    if (!inside || (best && best.root.length >= f.root.length)) continue;
    const adapter = boundOf(project).adapters.find((a) => a.id === f.id);
    if (adapter) best = { adapter, root: f.root };
  }
  return best?.adapter;
}
