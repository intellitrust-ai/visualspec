import type { SearchResult } from '@visualspec/protocol';
import { definedIn, type Element, type ResolvedProject } from '../model/types';
import { adapterOf } from './adapters';
import { structureOf } from './structure';
import { shownName, viewOf } from './views';

const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');

/**
 * Ricerca testuale su identificatore, titolo e testo di tutti gli elementi (Requisito 11). Un elemento è trovato se
 * contiene tutte le parole cercate, senza distinguere maiuscole, minuscole e accenti. Vengono prima gli elementi
 * indicati da un identificatore scritto nella ricerca (`adr 4`, `requisito 1.2`) o con l'intestazione cercata, poi quelli trovati nel titolo, poi
 * quelli trovati nel testo; a parità, nell'ordine di lettura.
 */
export function search(project: ResolvedProject, query: string, limit = 100): SearchResult[] {
  const q = fold(query).trim();
  if (!q) return [];
  const words = q.split(' ');
  const ids = new Set(adapterOf(project)?.identifiers(query) ?? []);
  const hits: { rank: number; result: SearchResult }[] = [];

  for (const e of project.elements.values()) {
    const path = definedIn(e);
    const result = (field: SearchResult['field'], excerpt?: string): SearchResult => ({
      id: e.id,
      type: e.type,
      ...(structureOf(project).isPart(e) ? { part: e.parent! } : {}),
      header: shownName(project, e),
      title: title(e),
      ...(path !== undefined ? { path } : {}),
      view: viewOf(project, e),
      field,
      ...(excerpt ? { excerpt } : {}),
    });
    // L'intestazione conta come l'identificatore: per un formato senza identificatori da citare è il nome breve
    // dell'elemento (Requisito 22.1).
    const id = fold(e.header === e.id ? e.id : `${e.id} ${e.header}`);
    const t = fold(title(e));
    if (ids.has(e.id) || words.every((w) => id.includes(w))) {
      const exact = ids.has(e.id) || fold(e.id) === q || fold(e.header) === q;
      hits.push({ rank: exact ? 0 : 1, result: result('id') });
    } else if (words.every((w) => t.includes(w) || id.includes(w))) {
      hits.push({ rank: 2, result: result('title') });
    } else {
      const text = fold(e.text);
      if (words.every((w) => text.includes(w) || t.includes(w) || id.includes(w))) {
        hits.push({ rank: 3, result: result('text', excerpt(e.text, words)) });
      }
    }
  }
  return hits
    .map((h, i) => ({ ...h, i }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, limit)
    .map((h) => h.result);
}

/** Il titolo, o l'inizio del testo per un elemento senza titolo. */
const title = (e: Element) => e.title || (e.summary ?? '');

/** Il testo intorno alla prima parola cercata trovata, su una riga. */
function excerpt(text: string, words: string[], radius = 60): string {
  const flat = text.replace(/\s+/g, ' ');
  const folded = fold(flat);
  let at = -1;
  for (const w of words) {
    const i = folded.indexOf(w);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return flat.slice(0, radius * 2);
  const start = Math.max(0, at - radius);
  const end = Math.min(flat.length, at + radius);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}
