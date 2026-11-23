import type { FormatAdapter } from '../formats/adapter';
import type { ProjectContent, ResolvedProject } from '../model/types';

/** L'adattatore che ha letto ciascun progetto: i passi successivi lo ritrovano dal contenuto. */
const adapters = new WeakMap<ProjectContent, FormatAdapter>();

export function bindAdapter(content: ProjectContent, adapter: FormatAdapter): void {
  adapters.set(content, adapter);
}

/**
 * L'adattatore di un progetto letto o risolto. Il legame è con l'oggetto restituito da `readProject`: una copia del
 * contenuto non ce l'ha, e allora è un errore, non un ripiego sul formato predefinito, che leggerebbe gli elementi di
 * un altro formato senza accorgersene.
 */
export function adapterOf(project: ProjectContent | ResolvedProject): FormatAdapter {
  const content = 'content' in project ? project.content : project;
  const adapter = adapters.get(content);
  if (!adapter)
    throw new Error('Progetto senza adattatore: il contenuto non viene da readProject.');
  return adapter;
}
