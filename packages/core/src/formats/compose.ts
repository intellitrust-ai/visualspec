// La composizione dei formati (ADR-012 D3, D4): le cartelle da elencare, il riconoscimento, il file delle impostazioni
// e la scelta dell'adattatore di ciascuna categoria.

import type {
  CategoryFormat,
  FormatCategory,
  FormatChoice,
  FormatInfo,
  ProjectFormats,
} from '@visualspec/protocol';
import type { Parsed } from '../kit/parse';
import type { Warning } from '../model/types';
import { CATEGORIES, type Certainty, type FormatAdapter } from './adapter';
import { ADAPTERS } from './index';

/** Un adattatore attivo e le categorie che serve nel progetto. */
export interface ActiveFormat {
  adapter: FormatAdapter;
  categories: FormatCategory[];
}

/** La cartella delle specifiche (format-archcentric.md, sezione 1): `spec` se il progetto ce l'ha, altrimenti il progetto. */
export const specRootOf = (paths: readonly string[]): string =>
  paths.some((p) => p.startsWith('spec/')) ? 'spec' : '';

/** Le cartelle in cima al progetto, viste dai percorsi dei suoi file: il `has` di `FormatAdapter.root`. */
export const topFolders =
  (paths: readonly string[]) =>
  (folder: string): boolean =>
    paths.some((p) => p.startsWith(`${folder}/`));

/** Il percorso relativo alla cartella `root` (`''` è il progetto), o `undefined` se il file non vi sta. */
export function underRoot(path: string, root: string): string | undefined {
  const rel = root ? (path.startsWith(`${root}/`) ? path.slice(root.length + 1) : undefined) : path;
  if (rel === undefined) return undefined;
  // Cartelle e file nascosti e le dipendenze restano fuori (format-archcentric.md, sezione 1).
  return rel.split('/').some((p) => p.startsWith('.') || p === 'node_modules') ? undefined : rel;
}

/**
 * Le cartelle da elencare e osservare, relative al progetto (ADR-012 D4): la cartella delle specifiche e quelle di
 * tutti gli adattatori, anche non attivi, perché il riconoscimento le guarda tutte. `folders` sono le cartelle in
 * cima al progetto; una cartella dentro un'altra già elencata non si ripete.
 */
export function listingRoots(
  folders: readonly string[],
  adapters: readonly FormatAdapter[] = ADAPTERS,
): { specRoot: string; roots: string[] } {
  const specRoot = folders.includes('spec') ? 'spec' : '';
  const roots = [specRoot];
  for (const a of adapters) {
    const root = a.root(specRoot, (f) => folders.includes(f));
    const top = root.split('/')[0]!;
    if (roots.some((r) => r === '' || root === r || root.startsWith(`${r}/`))) continue;
    if (folders.includes(top)) roots.push(root);
  }
  return { specRoot, roots };
}

/**
 * Le cartelle in cima al progetto che possono contenere documenti: `spec` e la prima cartella di ciascun adattatore.
 * L'osservazione della cartella del progetto scende solo in queste (ADR-008).
 */
export const rootFolders = (adapters: readonly FormatAdapter[] = ADAPTERS): string[] => [
  ...new Set([
    'spec',
    ...adapters.map((a) => a.root('spec', () => true).split('/')[0]!).filter(Boolean),
  ]),
];

// ---------- Il file delle impostazioni (ADR-012 D4)

export const SETTINGS_FILE = 'visualspec.settings';

/** `visualspec.settings` nella cartella delle specifiche, accanto al file di layout. */
export const settingsPath = (specRoot: string) =>
  specRoot ? `${specRoot}/${SETTINGS_FILE}` : SETTINGS_FILE;

/**
 * Le impostazioni lette da `visualspec.settings`: il formato scelto per ciascuna categoria. Un file che non è JSON
 * nella forma `{ "formats": { "<categoria>": "<formato>" } }` produce un avviso e non indica niente; le chiavi
 * sconosciute si ignorano.
 */
export function parseSettings(
  text: string,
  path: string,
): { formats: FormatChoice; warnings: Warning[] } {
  const invalid = {
    formats: {},
    warnings: [{ kind: 'impostazioni-non-valide', params: {}, path }],
  } as {
    formats: FormatChoice;
    warnings: Warning[];
  };
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return invalid;
  }
  const chosen = (data as { formats?: unknown } | null)?.formats;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return invalid;
  if (chosen === undefined) return { formats: {}, warnings: [] };
  if (typeof chosen !== 'object' || chosen === null || Array.isArray(chosen)) return invalid;
  const formats: FormatChoice = {};
  for (const c of CATEGORIES) {
    const v = (chosen as Record<string, unknown>)[c];
    if (v === undefined) continue;
    if (typeof v !== 'string') return invalid;
    formats[c] = v;
  }
  return { formats, warnings: [] };
}

/** Il testo di `visualspec.settings` per una scelta: completo e deterministico, con le categorie nel loro ordine. */
export function serializeSettings(choice: FormatChoice): string {
  const formats: FormatChoice = {};
  for (const c of CATEGORIES) if (choice[c] !== undefined) formats[c] = choice[c];
  return `${JSON.stringify({ formats }, null, 2)}\n`;
}

// ---------- Il riconoscimento (ADR-012 D4)

/** I file del progetto per il riconoscimento: i percorsi e la struttura dei documenti letti. */
export interface DetectFiles {
  paths: readonly string[];
  /** La struttura di un documento (percorso relativo al progetto); `undefined` se non è un testo letto. */
  parse(path: string): Parsed | undefined;
}

export interface DetectOptions {
  /** I formati di `visualspec.settings`, se il file c'è, e il suo percorso per gli avvisi. */
  settings?: FormatChoice;
  /**
   * I formati in uso prima di un aggiornamento (ADR-008): una candidata nuova non li sostituisce, ma produce un
   * avviso; e una categoria vuota con più candidate resta vuota, con un avviso, invece di chiedere.
   */
  current?: Partial<Record<FormatCategory, CategoryFormat>>;
  adapters?: readonly FormatAdapter[];
  /**
   * La cartella delle specifiche, se chi elenca i file la conosce: `spec` se la cartella esiste, anche senza documenti
   * (format-archcentric.md, sezione 1). Senza, si ricava dai percorsi (`specRootOf`).
   */
  specRoot?: string;
}

/** Il risultato del riconoscimento: i formati del progetto e gli adattatori attivi. */
export interface Detection extends Omit<ProjectFormats, 'available'> {
  specRoot: string;
  active: ActiveFormat[];
  warnings: Warning[];
}

const info = (a: FormatAdapter): FormatInfo => ({
  id: a.id,
  name: a.name,
  categories: [...a.categories],
});

/** I formati che l'applicazione sa leggere, nell'ordine in cui si propongono (ADR-015 D2). */
export const availableFormats = (adapters: readonly FormatAdapter[] = ADAPTERS): FormatInfo[] =>
  adapters.map(info);

/**
 * Decide l'adattatore di ciascuna categoria (ADR-012 D4): quello delle impostazioni, se vale; altrimenti, durante un
 * aggiornamento, quello in uso; altrimenti l'unica candidata, cioè l'unico adattatore certo o, se non ce ne sono,
 * l'unico possibile. Con più candidate e senza scelta il progetto aspetta l'utente (`choose`). Una categoria senza
 * candidate è servita dall'adattatore dell'altra, se sa servirla; se nessuna ha candidate, dal primo adattatore.
 */
export function detectFormats(files: DetectFiles, options: DetectOptions = {}): Detection {
  const adapters = options.adapters ?? ADAPTERS;
  const byId = new Map(adapters.map((a) => [a.id, a]));
  const specRoot = options.specRoot ?? specRootOf(files.paths);
  const warnings: Warning[] = [];

  const evidence = new Map<string, Partial<Record<FormatCategory, Certainty>>>();
  const has = topFolders(files.paths);
  for (const a of adapters) {
    const root = a.root(specRoot, has);
    const own = new Map<string, string>();
    for (const p of files.paths) {
      const rel = underRoot(p, root);
      if (rel !== undefined) own.set(rel, p);
    }
    const parse = (rel: string) => (own.has(rel) ? files.parse(own.get(rel)!) : undefined);
    try {
      evidence.set(a.id, a.detect({ root, paths: [...own.keys()], parse }));
    } catch {
      // Un riconoscimento che non riesce non riconosce niente: il progetto si apre lo stesso (Requisito 14).
      evidence.set(a.id, {});
    }
  }

  const serving = (c: FormatCategory) => adapters.filter((a) => a.categories.includes(c));
  const sPath = settingsPath(specRoot);
  const categories = {} as Record<FormatCategory, CategoryFormat>;
  for (const c of CATEGORIES) {
    const certain = serving(c).filter((a) => evidence.get(a.id)?.[c] === 'certo');
    const possible = serving(c).filter((a) => evidence.get(a.id)?.[c] === 'possibile');
    const candidates = (certain.length ? certain : possible).map((a) => a.id);
    const state: CategoryFormat = { candidates };
    const saved = options.settings?.[c];
    const current = options.current?.[c];
    const serves = (id: string | undefined) => !!id && !!byId.get(id)?.categories.includes(c);
    if (saved !== undefined && !serves(saved)) {
      warnings.push({ kind: 'impostazioni-non-valide', params: { format: saved }, path: sPath });
    }
    if (serves(saved)) {
      state.format = saved;
      state.source = 'impostazioni';
      if (candidates.length && !candidates.includes(saved!)) {
        warnings.push({
          kind: 'formato-diverso',
          params: { format: saved!, saved: true, candidates },
          path: '',
        });
      }
    } else if (current?.format && current.source !== 'predefinito' && serves(current.format)) {
      state.format = current.format;
      state.source = 'riconoscimento';
      if (candidates.some((x) => x !== current.format)) {
        warnings.push({
          kind: 'formato-diverso',
          params: { format: current.format, saved: false, candidates },
          path: '',
        });
      }
    } else if (candidates.length === 1) {
      state.format = candidates[0]!;
      state.source = 'riconoscimento';
    } else if (candidates.length > 1 && options.current) {
      warnings.push({ kind: 'formato-diverso', params: { saved: false, candidates }, path: '' });
    }
    categories[c] = state;
  }

  const choose =
    !options.current &&
    CATEGORIES.some((c) => !categories[c].format && categories[c].candidates.length > 1);

  // Le categorie senza candidate: le serve l'adattatore dell'altra categoria, se sa servirle.
  for (const c of CATEGORIES) {
    const state = categories[c];
    if (state.format || state.candidates.length) continue;
    const other = CATEGORIES.map((o) => categories[o]).find((s) => s !== state && s.format);
    if (other && byId.get(other.format!)?.categories.includes(c)) {
      state.format = other.format!;
      state.source = 'predefinito';
    }
  }
  if (
    !choose &&
    CATEGORIES.every((c) => !categories[c].format && !categories[c].candidates.length)
  ) {
    const first = adapters[0];
    for (const c of first?.categories ?? []) {
      categories[c] = { format: first!.id, source: 'predefinito', candidates: [] };
    }
  }

  // Le combinazioni da proporre: con `choose` le candidate; per il comando che cambia i formati, il formato in uso
  // e ogni formato che riconosce qualcosa del progetto. La prima è quella in uso.
  const options_ = (c: FormatCategory): string[] => {
    const s = categories[c];
    const chosen = s.format && s.source !== 'predefinito' ? [s.format] : [];
    if (choose) return chosen.length ? chosen : s.candidates;
    const detected = serving(c)
      .filter((a) => evidence.get(a.id)?.[c])
      .map((a) => a.id);
    return [...new Set([...chosen, ...detected])];
  };
  let choices: FormatChoice[] = [{}];
  for (const c of CATEGORIES) {
    const list = options_(c);
    if (list.length) choices = choices.flatMap((x) => list.map((f) => ({ ...x, [c]: f })));
  }
  if (choices.length === 1 && !Object.keys(choices[0]!).length) choices = [];

  const active: ActiveFormat[] = [];
  if (!choose) {
    for (const c of CATEGORIES) {
      const id = categories[c].format;
      const adapter = id ? byId.get(id) : undefined;
      if (!adapter) continue;
      const found = active.find((x) => x.adapter === adapter);
      if (found) found.categories.push(c);
      else active.push({ adapter, categories: [c] });
    }
  }
  return { specRoot, categories, choose, choices, active, warnings };
}

/** Gli adattatori attivi indicati da una scelta, con le categorie che servono; i formati sconosciuti si ignorano. */
export function activeFormats(
  choice: FormatChoice,
  adapters: readonly FormatAdapter[] = ADAPTERS,
): ActiveFormat[] {
  const active: ActiveFormat[] = [];
  for (const c of CATEGORIES) {
    const adapter = adapters.find((a) => a.id === choice[c] && a.categories.includes(c));
    if (!adapter) continue;
    const found = active.find((x) => x.adapter === adapter);
    if (found) found.categories.push(c);
    else active.push({ adapter, categories: [c] });
  }
  return active;
}
