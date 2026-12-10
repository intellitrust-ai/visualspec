// La scelta del formato del progetto (ADR-012 D4): le cartelle da elencare, il riconoscimento, il file delle
// impostazioni e l'adattatore che legge il progetto.

import type { FormatId, FormatInfo, ProjectFormat } from '@visualspec/protocol';
import type { Parsed } from '../kit/parse';
import type { Warning } from '../model/types';
import type { Certainty, FormatAdapter } from './adapter';
import { ADAPTERS } from './index';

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
 * tutti gli adattatori, non solo quello del progetto, perché il riconoscimento le guarda tutte. `folders` sono le cartelle in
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

/** Le impostazioni del progetto (ADR-012 D4). */
export interface ProjectSettings {
  /** Il formato scelto dall'utente. */
  format?: FormatId;
  /**
   * La cartella dei documenti, relativa alla cartella del progetto, scelta dall'utente quando nella cartella del
   * progetto non se ne riconosce nessuna (`docs/specifiche`, o `.` per la cartella stessa): aprendo la cartella del
   * progetto si leggono i documenti di questa (ADR-012 D4).
   */
  folder?: string;
}

/**
 * Le impostazioni lette da `visualspec.settings`: il formato scelto e la cartella dei documenti. Un file che non è
 * JSON nella forma `{ "format": "<formato>", "folder": "<cartella>" }` produce un avviso e non indica niente; le
 * altre chiavi si ignorano, tranne `formats`, la forma con un formato per categoria, che non vale. Una cartella che
 * non è un percorso relativo dentro il progetto (`/x`, `../x`, `a//b`) vale come assente, con l'avviso.
 */
export function parseSettings(
  text: string,
  path: string,
): ProjectSettings & { warnings: Warning[] } {
  const warning: Warning = { kind: 'impostazioni-non-valide', params: {}, path };
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { warnings: [warning] };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data))
    return { warnings: [warning] };
  if ('formats' in data) return { warnings: [warning] };
  const { format, folder } = data as { format?: unknown; folder?: unknown };
  if (format !== undefined && typeof format !== 'string') return { warnings: [warning] };
  const out: ProjectSettings & { warnings: Warning[] } = {
    ...(format !== undefined ? { format } : {}),
    warnings: [],
  };
  if (folder === undefined) return out;
  if (typeof folder === 'string' && validFolder(folder)) out.folder = folder;
  else out.warnings.push(warning);
  return out;
}

/** Un percorso relativo dentro il progetto, con `/`: `.` (il progetto stesso), o nessuna parte vuota, `.` o `..`. */
const validFolder = (folder: string) =>
  folder === '.' ||
  folder.split('/').every((p) => p !== '' && p !== '.' && p !== '..' && !p.includes('\\'));

/** Il testo di `visualspec.settings`: completo e deterministico, con le chiavi sempre nello stesso ordine. */
export const serializeSettings = (settings: ProjectSettings): string =>
  `${JSON.stringify(
    {
      ...(settings.format !== undefined ? { format: settings.format } : {}),
      ...(settings.folder !== undefined ? { folder: settings.folder } : {}),
    },
    null,
    2,
  )}\n`;

// ---------- Il riconoscimento (ADR-012 D4)

/** I file del progetto per il riconoscimento: i percorsi e la struttura dei documenti letti. */
export interface DetectFiles {
  paths: readonly string[];
  /** La struttura di un documento (percorso relativo al progetto); `undefined` se non è un testo letto. */
  parse(path: string): Parsed | undefined;
}

export interface DetectOptions {
  /** Il formato di `visualspec.settings`, se il file lo indica. */
  settings?: FormatId;
  /**
   * Il formato in uso prima di un aggiornamento (ADR-008): una candidata nuova non lo sostituisce, ma produce un
   * avviso, e più candidate non fanno chiedere.
   */
  current?: Pick<ProjectFormat, 'id' | 'source'>;
  adapters?: readonly FormatAdapter[];
  /**
   * La cartella delle specifiche, se chi elenca i file la conosce: `spec` se la cartella esiste, anche senza documenti
   * (format-archcentric.md, sezione 1). Senza, si ricava dai percorsi (`specRootOf`).
   */
  specRoot?: string;
  /**
   * Il percorso di `visualspec.settings` come lo mostra il progetto, per i suoi avvisi: il file sta nella cartella del
   * repository (ADR-001 D1), che può essere sopra la cartella aperta (`../visualspec.settings`).
   */
  settingsFile?: string;
}

/** Il risultato del riconoscimento: il formato del progetto e il suo adattatore. */
export interface Detection {
  specRoot: string;
  format: Omit<ProjectFormat, 'available'>;
  /** L'adattatore del progetto; `undefined` se il progetto aspetta che l'utente scelga (`format.choose`). */
  adapter: FormatAdapter | undefined;
  warnings: Warning[];
}

const info = (a: FormatAdapter): FormatInfo => ({ id: a.id, name: a.name });

/** I formati che l'applicazione sa leggere, nell'ordine in cui si propongono (ADR-015 D2). */
export const availableFormats = (adapters: readonly FormatAdapter[] = ADAPTERS): FormatInfo[] =>
  adapters.map(info);

/** L'adattatore di un formato; `undefined` se il formato è sconosciuto. */
export const adapterById = (
  id: FormatId | undefined,
  adapters: readonly FormatAdapter[] = ADAPTERS,
): FormatAdapter | undefined => adapters.find((a) => a.id === id);

/**
 * Decide il formato del progetto (ADR-012 D4): quello delle impostazioni, se è noto; altrimenti, durante un
 * aggiornamento, quello in uso; altrimenti l'unica candidata, cioè l'unico adattatore certo o, se non ce ne sono,
 * l'unico possibile. Con più candidate e senza scelta il progetto aspetta l'utente (`choose`). Senza candidate vale il
 * primo adattatore.
 */
export function detectFormat(files: DetectFiles, options: DetectOptions = {}): Detection {
  const adapters = options.adapters ?? ADAPTERS;
  const specRoot = options.specRoot ?? specRootOf(files.paths);
  const warnings: Warning[] = [];

  const evidence = new Map<string, Certainty | undefined>();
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
      evidence.set(a.id, undefined);
    }
  }

  const certain = adapters.filter((a) => evidence.get(a.id) === 'certo');
  const possible = adapters.filter((a) => evidence.get(a.id) === 'possibile');
  const candidates = (certain.length ? certain : possible).map((a) => a.id);
  const known = (id: string | undefined) => !!adapterById(id, adapters);
  const { settings, current } = options;
  const format: Omit<ProjectFormat, 'available'> = { candidates, choose: false, choices: [] };

  if (settings !== undefined && !known(settings)) {
    warnings.push({
      kind: 'impostazioni-non-valide',
      params: { format: settings },
      path: options.settingsFile ?? SETTINGS_FILE,
    });
  }
  if (known(settings)) {
    format.id = settings;
    format.source = 'impostazioni';
    if (candidates.length && !candidates.includes(settings!)) {
      warnings.push({
        kind: 'formato-diverso',
        params: { format: settings!, saved: true, candidates },
        path: '',
      });
    }
  } else if (
    current?.id &&
    known(current.id) &&
    (current.source !== 'predefinito' || candidates.length > 1)
  ) {
    format.id = current.id;
    format.source = current.source ?? 'riconoscimento';
    if (candidates.some((x) => x !== current.id)) {
      warnings.push({
        kind: 'formato-diverso',
        params: { format: current.id, saved: false, candidates },
        path: '',
      });
    }
  } else if (candidates.length === 1) {
    format.id = candidates[0]!;
    format.source = 'riconoscimento';
  } else if (candidates.length > 1) {
    format.choose = true;
  } else if (adapters[0]) {
    format.id = adapters[0].id;
    format.source = 'predefinito';
  }

  // I formati da proporre: con `choose` le candidate; per il comando che cambia il formato, quello in uso e ogni
  // formato che riconosce qualcosa del progetto. Il primo è quello in uso.
  const chosen = format.id && format.source !== 'predefinito' ? [format.id] : [];
  const detected = adapters.filter((a) => evidence.get(a.id)).map((a) => a.id);
  format.choices = format.choose ? candidates : [...new Set([...chosen, ...detected])];

  return { specRoot, format, adapter: adapterById(format.id, adapters), warnings };
}
