import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { Priority, Status } from '@visualspec/protocol';

/**
 * Le lingue dell'interfaccia (Requisito 18). I testi sono in un dizionario letto tramite un signal, così si cambia
 * lingua senza ricaricare la pagina: l'i18n di Angular (`$localize`) produrrebbe invece un'applicazione per lingua.
 */
export type Lang = 'it' | 'en';

export const LANGS: readonly Lang[] = ['it', 'en'];

/** I testi delle etichette dei nodi e dei collegamenti, usati da `notation.ts`. */
export interface NotationText {
  status: Record<Status, string>;
  /** Il contrassegno della priorità di un requisito, es. "priorità alta". */
  priority(p: Priority): string;
  decisions(n: number): string;
  children(n: number): string;
  /** Il nome dei tipi di relazione noti (format.md, sezione 6.3); per gli altri si usa il nome dell'attributo. */
  relation: Record<string, string>;
}

export interface Messages {
  langName: string;
  serverUnreachable: string;
  serverNotResponding: string;
  back: string;
  overviewContent: string;
  modes: { graph: string; document: string };
  views: Record<string, string>;
  overview: { requirements: string; adrs: string; plans: string };
  loading: string;
  loadingView: string;
  viewNotFound: string;
  diagramEditorUnavailable: string;
  documentViewUnavailable: string;
  files: {
    filter: string;
    empty: string;
    label: string;
    warnings(n: number): string;
  };
  graph: { zoomOut: string; zoomIn: string; fit: string; layoutFailed: string };
  picker: {
    title: string;
    parent: string;
    contains: string;
    noSubfolders: string;
    open: string;
    listFailed: string;
    openFailed: string;
  };
  notation: NotationText;
}

const IT: Messages = {
  langName: 'Italiano',
  serverUnreachable: 'server non raggiungibile',
  serverNotResponding: 'Il server non risponde',
  back: '← Indietro',
  overviewContent: "Contenuto della vista d'insieme",
  modes: { graph: 'Grafo', document: 'Documento' },
  views: {
    all: "Vista d'insieme",
    requirements: 'Requisiti',
    decisions: 'Decisioni',
    plans: 'Piani',
  },
  overview: { requirements: 'Requisiti', adrs: 'ADR', plans: 'Piani' },
  loading: 'Caricamento',
  loadingView: 'Caricamento della vista',
  viewNotFound: 'Vista non trovata',
  diagramEditorUnavailable: "L'editor dei diagrammi non è ancora disponibile.",
  documentViewUnavailable: 'La vista documento non è ancora disponibile.',
  files: {
    filter: 'Filtra i file',
    empty: 'Nessun file',
    label: 'File del progetto',
    warnings: (n) => (n === 1 ? '1 avviso' : `${n} avvisi`),
  },
  graph: {
    zoomOut: 'Riduci',
    zoomIn: 'Ingrandisci',
    fit: 'Adatta',
    layoutFailed: 'Impossibile disporre la vista',
  },
  picker: {
    title: 'Scegli la cartella del progetto',
    parent: 'Cartella superiore',
    contains: 'contiene',
    noSubfolders: 'Nessuna sottocartella',
    open: 'Apri questa cartella',
    listFailed: 'Impossibile elencare la cartella',
    openFailed: 'Impossibile aprire la cartella',
  },
  notation: {
    status: {
      proposto: 'proposto',
      accettato: 'accettato',
      'in corso': 'in corso',
      implementato: 'implementato',
      rifiutato: 'rifiutato',
      deprecato: 'deprecato',
      superato: 'superato',
    },
    priority: (p) => `priorità ${p}`,
    decisions: (n) => (n === 1 ? '1 decisione' : `${n} decisioni`),
    children: (n) => `+ ${n} ${n === 1 ? 'figlio' : 'figli'}`,
    relation: {
      correlato: 'Correlato',
      presuppone: 'Presuppone',
      soddisfa: 'Soddisfa',
      realizza: 'Realizza',
      'deriva-da': 'Deriva da',
      raffina: 'Raffina',
      sostituisce: 'Sostituisce',
      'sostituito-da': 'Sostituito da',
    },
  },
};

const PRIORITY_EN: Record<Priority, string> = { alta: 'high', media: 'medium', bassa: 'low' };

const EN: Messages = {
  langName: 'English',
  serverUnreachable: 'server unreachable',
  serverNotResponding: 'The server is not responding',
  back: '← Back',
  overviewContent: 'Overview content',
  modes: { graph: 'Graph', document: 'Document' },
  views: {
    all: 'Overview',
    requirements: 'Requirements',
    decisions: 'Decisions',
    plans: 'Plans',
  },
  overview: { requirements: 'Requirements', adrs: 'ADRs', plans: 'Plans' },
  loading: 'Loading',
  loadingView: 'Loading the view',
  viewNotFound: 'View not found',
  diagramEditorUnavailable: 'The diagram editor is not available yet.',
  documentViewUnavailable: 'The document view is not available yet.',
  files: {
    filter: 'Filter files',
    empty: 'No files',
    label: 'Project files',
    warnings: (n) => (n === 1 ? '1 warning' : `${n} warnings`),
  },
  graph: {
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    fit: 'Fit',
    layoutFailed: 'Unable to lay out the view',
  },
  picker: {
    title: 'Choose the project folder',
    parent: 'Parent folder',
    contains: 'contains',
    noSubfolders: 'No subfolders',
    open: 'Open this folder',
    listFailed: 'Unable to list the folder',
    openFailed: 'Unable to open the folder',
  },
  notation: {
    status: {
      proposto: 'proposed',
      accettato: 'accepted',
      'in corso': 'in progress',
      implementato: 'implemented',
      rifiutato: 'rejected',
      deprecato: 'deprecated',
      superato: 'superseded',
    },
    priority: (p) => `${PRIORITY_EN[p]} priority`,
    decisions: (n) => (n === 1 ? '1 decision' : `${n} decisions`),
    children: (n) => `+ ${n} ${n === 1 ? 'child' : 'children'}`,
    relation: {
      correlato: 'Related',
      presuppone: 'Depends on',
      soddisfa: 'Satisfies',
      realizza: 'Implements',
      'deriva-da': 'Derives from',
      raffina: 'Refines',
      sostituisce: 'Supersedes',
      'sostituito-da': 'Superseded by',
    },
  },
};

export const MESSAGES: Record<Lang, Messages> = { it: IT, en: EN };

const STORAGE_KEY = 'visualspec.lang';

const isLang = (v: unknown): v is Lang => v === 'it' || v === 'en';

/** La lingua iniziale: quella scelta in precedenza, altrimenti la prima del browser che conosciamo, altrimenti l'inglese. */
export function initialLang(stored: string | null, preferred: readonly string[]): Lang {
  if (isLang(stored)) return stored;
  for (const p of preferred) {
    const base = p.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'en';
}

/** La lingua dell'interfaccia: un signal, ricordato nel browser e riportato su `<html lang>`. */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly document = inject(DOCUMENT);
  private readonly storage = storage(this.document.defaultView);

  readonly lang = signal<Lang>(
    initialLang(read(this.storage), this.document.defaultView?.navigator.languages ?? []),
  );
  /** I testi della lingua attuale. */
  readonly t = computed(() => MESSAGES[this.lang()]);

  constructor() {
    effect(() => {
      const lang = this.lang();
      this.document.documentElement.lang = lang;
      try {
        this.storage?.setItem(STORAGE_KEY, lang);
      } catch {
        // Archivio del browser non disponibile: la scelta vale solo per questa pagina.
      }
    });
  }
}

function storage(w: Window | null): Storage | undefined {
  try {
    return w?.localStorage;
  } catch {
    return undefined;
  }
}

function read(s: Storage | undefined): string | null {
  try {
    return s?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}
