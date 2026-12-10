import {
  HttpClient,
  HttpErrorResponse,
  httpResource,
  type HttpResourceRef,
} from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type {
  CreateDiagramRequest,
  DiagramSource,
  ElementDetail,
  FilesResponse,
  HealthResponse,
  ProjectInfo,
  SearchResult,
  View,
  ViewId,
  ViewNode,
  Warning,
} from '@visualspec/protocol';
import { Title } from '@angular/platform-browser';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { firstValueFrom } from 'rxjs';
import { DetailPanel, type DetailTarget } from './detail/detail-panel';
import { DocumentView, type DocumentPlace } from './document/document-view';
import { FileList } from './files/file-list';
import { Resizer } from './content/resizer';
import { documentOf, fileTree, nodeForPlace } from './files/file-tree';
import { FilterPanel } from './filters/filter-panel';
import { ViewFilters, filterParams, filterTypes } from './filters/filters';
import { Format, heading } from './format/format';
import type { FormatNotation } from './graph/notation';
import { DiagramEditor } from './diagram/diagram-editor';
import { GraphView } from './graph/graph-view';
import { LayoutStore } from './graph/layout-store';
import { I18n, LANGS, type Lang } from './i18n';
import { THEMES, Theme, type ThemeChoice } from './theme';
import { Live, onNotice, reloader } from './live/live';
import type { ShowOptions } from './graph/diagram';
import {
  ALL_OVERVIEW,
  encodePlace,
  Navigation,
  overviewParams,
  type OverviewOptions,
  type Place,
} from './navigation';
import { FolderPicker } from './project/folder-picker';
import { DocumentsChooser } from './project/documents-chooser';
import { FormatChooser, formatName } from './project/format-chooser';
import { Search } from './search/search';
import { SearchBox } from './search/search-box';
import { WarningList } from './warnings/warning-list';

/** Il valore di una risorsa, `undefined` mentre carica o se la richiesta è fallita (`value()` lancia un errore). */
export const valueOf = <T>(r: HttpResourceRef<T | undefined>) =>
  computed(() => (r.hasValue() ? r.value() : undefined));

/** Gli avvisi che indicano un duplicato: l'elemento che nominano è l'altro, quello che vale. */
const DUPLICATES = new Set<Warning['kind']>([
  'requisito-duplicato',
  'adr-duplicato',
  'piano-duplicato',
  'decisione-duplicata',
]);

interface ViewRequest {
  url: string;
  params: Record<string, string>;
}

const sameRequest = (a: ViewRequest | undefined, b: ViewRequest | undefined) =>
  a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));

/** Lo stesso luogo, a parte l'elemento selezionato: selezionare un nodo non porta altrove. */
const sameSpot = (a: Place | undefined, b: Place | undefined) =>
  a === b || (!!a && !!b && encodePlace({ ...a, focus: '' }) === encodePlace({ ...b, focus: '' }));

/**
 * Il guscio dell'applicazione (Requisito 4): ricerca e avvisi in alto, elenco dei file a sinistra, vista scelta al
 * centro e, nella vista grafica, il dettaglio dell'elemento selezionato a destra.
 */
@Component({
  selector: 'app-root',
  imports: [
    DetailPanel,
    DiagramEditor,
    DocumentView,
    FileList,
    Resizer,
    FilterPanel,
    FolderPicker,
    DocumentsChooser,
    FormatChooser,
    GraphView,
    HlmAlert,
    HlmBadge,
    HlmButton,
    HlmCheckbox,
    HlmSpinner,
    HlmToggleGroupImports,
    SearchBox,
    WarningList,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly nav = inject(Navigation);
  protected readonly i18n = inject(I18n);
  protected readonly search = inject(Search);
  private readonly filters = inject(ViewFilters);
  /** La descrizione del formato del progetto, per tutti i componenti che la mostrano (ADR-012 D3). */
  private readonly description = inject(Format);
  private readonly http = inject(HttpClient);
  private readonly title = inject(Title);
  protected readonly t = this.i18n.t;
  protected readonly langs = LANGS.map((value) => ({ value, label: value.toUpperCase() }));
  protected readonly theme = inject(Theme);
  protected readonly themes = THEMES;
  /** Le icone del selettore del tema (Lucide `monitor`, `sun` e `moon`, licenza ISC), scritte qui senza la libreria. */
  protected readonly themeIcons: Record<ThemeChoice, string> = {
    system:
      'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8 21h8 M12 17v4',
    light:
      'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M12 2v2 M12 20v2 M4.93 4.93l1.41 1.41 M17.66 17.66l1.41 1.41 M2 12h2 M20 12h2 M6.34 17.66l-1.41 1.41 M19.07 4.93l-1.41 1.41',
    dark: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z',
  };

  protected readonly health = httpResource<HealthResponse>(() => '/api/health');
  protected readonly version = valueOf(this.health);
  /** Il progetto, con la descrizione del formato nella lingua dell'interfaccia: si rilegge quando cambia (ADR-012 D3). */
  protected readonly project = httpResource<ProjectInfo>(() => ({
    url: '/api/project',
    params: { lang: this.i18n.lang() },
  }));
  /**
   * Il progetto mostrato. Mentre si rilegge per un'altra lingua resta quello di prima: la richiesta nuova svuoterebbe
   * la risorsa, e la pagina toglierebbe elenco dei file e viste, perdendo selezione e inquadratura (Requisito 18).
   */
  private readonly projectValue = valueOf(this.project);
  protected readonly info = linkedSignal<
    { value: ProjectInfo | undefined; loading: boolean },
    ProjectInfo | undefined
  >({
    source: () => ({ value: this.projectValue(), loading: this.project.isLoading() }),
    computation: (s, previous) => s.value ?? (s.loading ? previous?.value : undefined),
  });
  /**
   * Il progetto di cui si legge l'elenco dei file: lo stesso progetto riletto dopo una notifica non cambia, e l'elenco
   * mostrato resta finché arriva quello nuovo. Una richiesta nuova, invece, lo svuoterebbe.
   */
  private readonly filesOf = computed(() => {
    const info = this.info();
    return info?.folder && !info.format?.choose ? `${info.folder}\n${info.format?.id ?? ''}` : '';
  });
  /** L'elenco dei file; non c'è finché il progetto aspetta la scelta del formato (Requisito 20.3). */
  protected readonly files = httpResource<FilesResponse>(() =>
    this.filesOf() ? '/api/files' : undefined,
  );
  protected readonly filesValue = valueOf(this.files);
  /** Dopo una notifica (ADR-008 D4) si rileggono progetto, file e vista, anche se una loro richiesta è in corso. */
  private readonly projectReload = reloader(this.project);
  private readonly filesReload = reloader(this.files);
  protected readonly tree = computed(() => {
    const files = this.filesValue();
    return files ? fileTree(files, this.t().views) : [];
  });

  /** Il formato del progetto (Requisito 20.3). */
  protected readonly format = computed(() => this.info()?.format);
  /** I nomi dei formati, per gli avvisi che li nominano. */
  protected readonly formatNames = computed(() =>
    Object.fromEntries((this.format()?.available ?? []).map((f) => [f.id, f.name])),
  );
  /** Il formato in uso, come si mostra nell'intestazione. */
  protected readonly formatName = computed(() => {
    const f = this.format();
    return f && !f.choose && f.id ? formatName(f.id, f) : '';
  });
  /** La scelta del formato aperta dal comando dell'intestazione o da un avviso. */
  protected readonly choosingFormats = signal(false);
  /** Si mostra la scelta del formato al posto del progetto: richiesta dall'utente, o necessaria (riconoscimento ambiguo). */
  protected readonly showChooser = computed(
    () => !!this.format()?.choose || (this.choosingFormats() && !!this.format()),
  );

  protected readonly place = this.nav.place;
  /** La voce dell'elenco dei file del luogo attuale. */
  protected readonly entryNode = computed(() => nodeForPlace(this.tree(), this.place()) ?? null);
  protected readonly entry = computed(() => this.entryNode()?.data);
  /** Il file della vista documento, per il selettore Grafo / Documento. */
  protected readonly documentPath = computed(() => {
    const p = this.place();
    return p?.path ?? (p?.view ? documentOf(this.tree(), p.view) : undefined);
  });
  protected readonly isDiagram = computed(() => !!this.documentPath()?.endsWith('.mermaid'));
  /**
   * Dove portare la vista documento: cambia solo con il luogo, così ogni visita si raggiunge una volta. Tornando a un
   * documento con Indietro / Avanti, il punto in cui lo si stava leggendo.
   */
  protected readonly documentPlace = computed<DocumentPlace>(() => {
    const p = this.place();
    const reading = this.nav.reading();
    return {
      ...(reading ? { reading } : {}),
      ...(p?.focus ? { focus: p.focus } : {}),
      ...(p?.line ? { line: p.line } : {}),
      ...(p?.diagram !== undefined ? { diagram: p.diagram } : {}),
    };
  });

  /**
   * La richiesta della vista: cambia solo se cambiano la vista, le opzioni della vista d'insieme o i filtri, non
   * l'elemento centrato, così spostarsi nella stessa vista non la ricalcola.
   */
  private readonly viewRequest = computed<ViewRequest | undefined>(
    () => {
      const p = this.place();
      if (!p || p.mode !== 'graph' || !p.view || !this.info()?.folder || this.format()?.choose)
        return undefined;
      const overview = p.view === 'all' ? overviewParams(p.overview ?? ALL_OVERVIEW) : {};
      const filters = filterParams(this.filters.state(), this.description.description());
      return { url: '/api/view', params: { id: p.view, ...overview, ...filters } };
    },
    { equal: sameRequest },
  );
  private readonly viewResource = httpResource<View>(() => this.viewRequest());
  private readonly viewReload = reloader(this.viewResource);
  private readonly viewValue = valueOf(this.viewResource);
  /**
   * L'ultima vista ricevuta: resta disegnata mentre arriva la successiva, ma non se la richiesta fallisce (si vedrebbe
   * la vista precedente sotto il messaggio di errore).
   */
  protected readonly view = linkedSignal<View | null | undefined, View | undefined>({
    source: () => (this.viewResource.error() ? null : this.viewValue()),
    computation: (v, previous) => (v === null ? undefined : (v ?? previous?.value)),
  });
  /**
   * Il luogo e l'inquadratura raggiunti dalla vista grafica, con le opzioni calcolate da essi. Mentre la vista del luogo
   * nuovo carica, resta il valore precedente, così il luogo nuovo non si applica alla vista vecchia ancora disegnata.
   */
  private readonly reached = linkedSignal<
    { loading: boolean; place: Place | undefined; viewport: ShowOptions['viewport'] },
    { place: Place | undefined; viewport: ShowOptions['viewport']; options: ShowOptions }
  >({
    source: () => ({
      loading: this.viewResource.isLoading(),
      place: this.place(),
      viewport: this.nav.viewport(),
    }),
    computation: ({ loading, place, viewport }, previous) => {
      const prev = previous?.value;
      if (prev && (loading || (prev.place === place && prev.viewport === viewport))) return prev;
      const options = {
        ...(place?.focus ? { focus: place.focus } : {}),
        ...(viewport ? { viewport } : {}),
      };
      return { place, viewport, options };
    },
  });
  /**
   * Dove portare la vista grafica: elemento e inquadratura del luogo attuale. Per lo stesso luogo resta lo stesso
   * oggetto: la vista grafica riconosce così una vista ricevuta di nuovo (es. con altri filtri).
   */
  protected readonly graphPlace = computed(() => this.reached().options);
  protected readonly viewLoading = this.viewResource.isLoading;
  protected readonly viewError = computed(() => (this.viewResource.error() ? true : false));

  /**
   * La vista grafica del luogo. È un `computed` perché notifica solo quando la vista cambia: `linkedSignal` ricalcola
   * a ogni notifica della sorgente, e selezionare un nodo cambia il luogo ma non la vista.
   */
  private readonly graphViewId = computed(() =>
    this.place()?.mode === 'graph' ? this.place()?.view : undefined,
  );

  /**
   * L'elemento selezionato nella vista grafica, di cui si mostra il dettaglio (Requisito 10). Si azzera cambiando
   * vista: la vista nuova, una volta disegnata, comunica la sua selezione.
   */
  protected readonly selected = linkedSignal<ViewId | undefined, string | null>({
    source: this.graphViewId,
    computation: () => null,
  });

  protected readonly modes = computed(() => [
    { label: this.t().modes.graph, value: 'graph' },
    { label: this.t().modes.document, value: 'document' },
  ]);

  /**
   * Le opzioni della vista d'insieme (Requisito 3): una per tipo di elemento del formato che non è una parte, con il suo
   * nome; le parti seguono il loro contenitore.
   */
  protected readonly overviewOptions = computed(() => {
    const d = this.description.description();
    const notation = this.description.notation();
    const without = this.place()?.overview?.without ?? [];
    return filterTypes(d).map((type) => ({
      key: type,
      types: [type],
      label: heading(notation.type(type)?.plural ?? type),
      checked: !without.includes(type),
    }));
  });

  private readonly graph = viewChild(GraphView);
  private readonly diagramEditor = viewChild(DiagramEditor);
  private readonly documentView = viewChild(DocumentView);

  private readonly live = inject(Live);
  /** Cresce quando il layout della vista mostrata è cambiato altrove (ADR-008): la vista grafica usa quello ricevuto. */
  protected readonly layoutRevision = signal(0);
  /** Il documento o la vista mostrati non esistono più (ADR-008 D4): lo si dice all'utente. */
  protected readonly removed = signal<{ kind: 'document' | 'view'; name: string } | null>(null);
  /**
   * Il luogo mostrato quando sono arrivati gli ultimi cambiamenti dei documenti: se il suo documento o la sua vista
   * spariscono, sono stati eliminati. Un luogo che non è mai esistito (un indirizzo sbagliato) mostra invece l'errore.
   */
  private noticePlace: Place | undefined;

  constructor() {
    // La descrizione arriva con il progetto, nella lingua dell'interfaccia; mentre il progetto si rilegge resta quella
    // di prima, così le viste non perdono nomi e colori.
    effect(() => {
      const info = this.info();
      if (info) this.description.description.set(info.description);
    });
    // Lasciando un luogo se ne ricorda il punto del documento o l'inquadratura della vista grafica, se è quella del
    // luogo (mentre arriva un'altra vista, quella disegnata è ancora la vecchia).
    this.nav.snapshot = () => {
      const p = this.place();
      if (p?.mode === 'document') {
        const reading = this.documentView()?.reading();
        return reading ? { reading } : {};
      }
      const viewport = this.view()?.id === p?.view ? this.graph()?.currentViewport() : undefined;
      return viewport ? { viewport } : {};
    };
    // Il nome del progetto nel titolo della scheda, per distinguere più progetti aperti in più schede.
    effect(() => {
      const name = this.info()?.name;
      this.title.setTitle(name ? `${name} · VisualSpec` : 'VisualSpec');
    });
    // Senza un luogo nell'indirizzo si apre la vista dei requisiti, o la vista d'insieme se non ci sono requisiti.
    effect(() => {
      const files = this.filesValue();
      if (!files || this.place()) return;
      untracked(() => this.goHome(files));
    });

    // Aggiornamento automatico (ADR-008 D4): si richiede di nuovo solo ciò che si mostra; vista, inquadratura e
    // selezione restano, perché il luogo non cambia.
    onNotice(this.live.documents, () => {
      this.noticePlace = this.place();
      // Il progetto riletto dice i formati (cambiano con i documenti) e, dopo una riconnessione, se è stato aperto un
      // altro progetto (sotto).
      this.projectReload.reload();
      this.filesReload.reload();
      if (this.viewRequest()) this.viewReload.reload();
    });
    onNotice(this.live.layout, (change) => {
      this.filesReload.reload(); // il numero delle voci orfane
      const p = this.place();
      const shown = p?.mode === 'graph' ? p.view : undefined;
      if (!shown || !this.viewRequest()) return;
      if (change.views !== null && !change.views.includes(shown)) return;
      this.layoutRevision.update((n) => n + 1);
      this.viewResource.reload();
    });
    // Un'altra scheda ha aperto o chiuso un progetto: il server ne ha uno solo (Requisito 7).
    onNotice(this.live.opening, () => {
      this.nav.clear();
      this.project.reload();
      this.reloadFiles(); // stesso indirizzo, altro progetto
    });

    // Il progetto aperto è diverso da quello mostrato (es. cambiato mentre la connessione era caduta): il luogo
    // apparteneva al progetto precedente.
    let shownFolder: string | null | undefined;
    effect(() => {
      const folder = this.info()?.folder;
      if (folder === undefined) return;
      const before = shownFolder;
      shownFolder = folder;
      if (before !== undefined && before !== folder) untracked(() => this.nav.clear());
    });

    // Il documento mostrato è stato eliminato: lo si dice e si torna alla vista iniziale.
    effect(() => {
      const files = this.filesValue();
      const place = this.place();
      const path = place?.path;
      if (!files || !path || files.files.some((f) => f.path === path)) return;
      // Un elenco arrivato dopo la notifica può essere di prima (vedi sotto per la vista).
      if (this.filesReload.stale()) return;
      if (
        !sameSpot(
          place,
          untracked(() => this.noticePlace),
        )
      )
        return;
      untracked(() => {
        this.removed.set({ kind: 'document', name: path });
        this.goHome(files);
      });
    });
    // Lo stesso per una vista che non esiste più (es. l'ADR è stato eliminato o rinumerato).
    effect(() => {
      const error = this.viewResource.error();
      const place = this.place();
      const view = place?.view;
      const files = this.filesValue();
      if (!(error instanceof HttpErrorResponse) || error.status !== 404 || !view || !files) return;
      // Un 404 arrivato dopo la notifica può essere la risposta a una richiesta partita prima, quando la vista non
      // esisteva ancora (es. appena creata sul disco): decide la risposta alla richiesta nuova.
      if (this.viewReload.stale()) return;
      if (
        !sameSpot(
          place,
          untracked(() => this.noticePlace),
        )
      )
        return;
      // Se manca la vista iniziale stessa resta il messaggio di errore: tornarci non servirebbe.
      if (view === homeView(files, this.description.notation())) return;
      untracked(() => {
        this.removed.set({ kind: 'view', name: view });
        this.goHome(files);
      });
    });
  }

  /** La vista iniziale: la prima cartella con una gerarchia, o la vista d'insieme. */
  private goHome(files: FilesResponse): void {
    const view = homeView(files, this.description.notation());
    this.nav.replace({
      mode: 'graph',
      view,
      ...(view === 'all' ? { overview: ALL_OVERVIEW } : {}),
    });
  }

  protected open(place: Place): void {
    this.removed.set(null);
    const go = () => this.nav.go(place);
    // Lasciando l'editor dei diagrammi si salva prima il testo che mostra (ADR-004 D2); se non si è potuto salvare si
    // resta nell'editor, che lo dice (una seconda richiesta di uscire le abbandona).
    const editor = this.diagramEditor();
    if (editor) void editor.leave().then((ok) => ok && go());
    else go();
  }

  /** Un blocco di diagramma della vista documento si apre nell'editor (ADR-004 D1). */
  protected editDiagram(index: number): void {
    const p = this.place();
    const path = this.documentPath();
    if (!p || !path) return;
    this.open({
      mode: 'document',
      path,
      ...(p.view ? { view: p.view } : {}),
      diagram: index,
      edit: true,
    });
  }

  /** Chiudendo l'editor di un blocco si torna alla vista documento, sul blocco (ADR-004 D1). */
  protected closeEditor(): void {
    const p = this.place();
    if (!p) return;
    const next: Place = { ...p };
    delete next.edit;
    // Al blocco appena modificato, non a un punto di lettura che la voce ricordasse.
    this.nav.replace(next, null);
  }

  /** Il percorso proposto per un diagramma nuovo, relativo alla cartella delle specifiche; `null` senza il modulo. */
  protected readonly newDiagram = signal<string | null>(null);
  protected readonly newDiagramError = signal<string | null>(null);

  protected startNewDiagram(): void {
    this.newDiagramError.set(null);
    this.newDiagram.set(this.t().files.newDiagramName);
  }

  /** Crea un file di diagramma e lo apre nell'editor (Requisito 15). */
  protected async createDiagram(): Promise<void> {
    const name = (this.newDiagram() ?? '').trim().replace(/^\/+/, '');
    if (!name) return;
    // Nella cartella del formato, la radice dell'elenco dei file (ADR-012 D4).
    const root = this.filesValue()?.root ?? this.info()?.specRoot ?? '';
    const file = /\.mermaid$/i.test(name) ? name : `${name}.mermaid`;
    const path = root ? `${root}/${file}` : file;
    try {
      await firstValueFrom(
        this.http.post<DiagramSource>('/api/diagram', { path } satisfies CreateDiagramRequest),
      );
    } catch (e) {
      const error =
        e instanceof HttpErrorResponse ? (e.error as { error?: string } | null)?.error : '';
      this.newDiagramError.set(
        error && /^E[A-Z]+$/.test(error)
          ? (this.t().warnings.reasons[error] ?? error)
          : this.t().files.invalidPath,
      );
      return;
    }
    this.newDiagram.set(null);
    this.filesReload.reload();
    this.open({ mode: 'document', path });
  }

  /** Un nodo esterno apre la vista del suo documento, centrata sull'elemento (Requisito 4). */
  protected openExternal(node: ViewNode): void {
    this.open({ mode: 'graph', view: node.view, focus: node.id });
  }

  /**
   * Un elemento nominato nel pannello di dettaglio: se è un nodo della vista lo si centra lì, altrimenti si apre la
   * vista del suo documento (Requisito 10).
   */
  protected relate(target: DetailTarget): void {
    const p = this.place();
    const node = this.view()?.nodes.find((n) => n.id === target.id);
    if (p && node && !node.external) this.open({ ...p, focus: target.id });
    else void this.goToElement(target.id, 'graph', target.view ?? node?.view);
  }

  /** La vista grafica del documento dell'elemento del pannello, centrata sull'elemento (Requisito 10). */
  protected openViewOf(d: ElementDetail): void {
    this.open({ mode: 'graph', view: d.view, focus: d.id });
  }

  /** Il documento che contiene l'elemento del pannello, dal punto in cui inizia (Requisito 10). */
  protected openDocumentOf(d: ElementDetail): void {
    this.open({ mode: 'document', view: d.view, path: d.path, focus: d.id });
  }

  /** Un link a un altro file del progetto: la sua vista documento (Requisito 4.3). */
  protected openFile(path: string): void {
    this.open(this.documentAt(path));
  }

  /** La vista documento di un file, con la vista grafica del file per il selettore Grafo / Documento. */
  private documentAt(path: string, line?: number): Place {
    const view = nodeForPlace(this.tree(), { mode: 'document', path })?.data?.place?.view;
    return { mode: 'document', path, ...(view ? { view } : {}), ...(line ? { line } : {}) };
  }

  protected openResult(r: SearchResult): void {
    this.open({ mode: 'graph', view: r.view, ...(r.path ? { path: r.path } : {}), focus: r.id });
  }

  /**
   * Un avviso porta all'elemento coinvolto (Requisito 14); un avviso senza elemento, o su un duplicato, porta al punto
   * del documento in cui si trova.
   */
  protected async openWarning(w: Warning): Promise<void> {
    // Gli avvisi sul formato permettono di sceglierlo di nuovo (Requisito 20.3).
    if (w.kind === 'formato-diverso' || w.kind === 'impostazioni-non-valide') {
      this.choosingFormats.set(true);
      return;
    }
    if (w.element && !DUPLICATES.has(w.kind)) {
      if (await this.goToElement(w.element, 'graph')) return;
    }
    // `visualspec.layout` e `visualspec.settings` non sono documenti: i loro avvisi non portano da nessuna parte.
    if (
      w.path &&
      !w.kind.startsWith('layout-') &&
      w.kind !== 'file-ignorato' &&
      w.kind !== 'cartella-documenti-mancante'
    )
      this.open(this.documentAt(w.path, w.line));
  }

  /**
   * Va a un elemento nella vista grafica o nella vista documento del suo documento. Se la vista non è nota la chiede
   * al server; restituisce `false` se l'elemento non esiste. Se nel frattempo l'utente è andato altrove, non si muove
   * e restituisce `true`: chi chiama non deve ripiegare su un'altra destinazione.
   */
  protected async goToElement(id: string, mode: Place['mode'], view?: string): Promise<boolean> {
    if (mode === 'graph' && view) {
      this.open({ mode, view, focus: id });
      return true;
    }
    const from = this.place();
    let d: ElementDetail;
    try {
      d = await firstValueFrom(this.http.get<ElementDetail>('/api/element', { params: { id } }));
    } catch {
      return this.place() !== from;
    }
    if (this.place() === from) this.open({ mode, view: d.view, path: d.path, focus: id });
    return true;
  }

  /**
   * L'utente ha selezionato un nodo della vista grafica (Requisito 10): il nodo entra nel luogo, con una voce nuova
   * della cronologia che parte dall'inquadratura attuale, così la vista non si muove e Indietro torna alla selezione
   * di prima. Togliere la selezione cambia solo l'indirizzo.
   */
  protected choose(id: string | null): void {
    const p = this.place();
    if (!p || p.mode !== 'graph') return;
    // Mentre arriva un'altra vista, il clic è su un nodo della vista vecchia ancora disegnata: non è del luogo.
    if (this.view()?.id !== p.view) return;
    const next: Place = { ...p };
    delete next.focus;
    delete next.line;
    if (id) next.focus = id;
    const viewport = this.graph()?.currentViewport();
    const kept = viewport ? { viewport } : {};
    if (id) this.nav.go(next, kept);
    // Si era partiti da lì: ci si torna, invece di lasciare due voci uguali una dopo l'altra.
    else if (this.nav.cameFrom(next)) this.nav.retreat(kept);
    else this.nav.replace(next, kept);
  }

  /** Chiudendo il pannello di dettaglio si toglie la selezione, anche se la vista grafica non ne ha una. */
  protected closeDetail(): void {
    this.selected.set(null);
    this.graph()?.select(null);
    this.choose(null);
  }

  /**
   * Il selettore Grafo / Documento passa dall'elemento selezionato allo stesso elemento nell'altra vista (Requisito
   * 4.3): dal grafo, all'elemento selezionato o a quello della vista; dal documento, all'elemento che si sta leggendo.
   */
  protected setMode(value: unknown): void {
    if (value !== 'graph' && value !== 'document') return;
    const mode: Place['mode'] = value;
    const p = this.place();
    if (!p || p.mode === mode) return;
    // Senza un nodo selezionato, il documento è il file da cui si è arrivati (`design.md`, non la proposta della
    // change), dall'elemento della vista se è lì (un ADR di `decisions.md`).
    const own =
      p.view &&
      !this.isCollection(p.view) &&
      (!p.path || documentOf(this.tree(), p.view) === p.path)
        ? p.view
        : undefined;
    const focus =
      mode === 'document' ? (this.selected() ?? own) : this.documentView()?.currentElement();
    if (focus) {
      void this.goToElement(focus, mode).then((ok) => {
        if (!ok) this.switchMode(mode);
      });
    } else this.switchMode(mode);
  }

  private switchMode(mode: Place['mode']): void {
    const p = this.place();
    const path = this.documentPath();
    if (!p) return;
    const next: Place = { ...p, mode, ...(path ? { path } : {}) };
    delete next.focus;
    delete next.line;
    this.open(next);
  }

  /**
   * Le viste di un contenitore che non è un elemento: la vista d'insieme, quelle delle cartelle e dei documenti
   * (ADR-012 D5). Le altre hanno l'identificatore del loro elemento.
   */
  private isCollection(view: ViewId): boolean {
    return view === 'all' || view.startsWith('dir:') || view.startsWith('doc:');
  }

  /** Mostra o esclude dalla vista d'insieme gli elementi di alcuni tipi. */
  protected setOverview(types: string[], shown: boolean): void {
    const p = this.place();
    if (!p) return;
    const before = (p.overview ?? ALL_OVERVIEW).without;
    const without: OverviewOptions['without'] = shown
      ? before.filter((r) => !types.includes(r))
      : [...before, ...types.filter((r) => !before.includes(r))];
    this.nav.replace({ ...p, overview: { without } });
  }

  /**
   * Il formato, o la cartella dei documenti, scelto è salvato: il progetto riletto si mostra dalla vista iniziale.
   */
  protected formatChosen(info: ProjectInfo): void {
    this.choosingFormats.set(false);
    this.project.set(info);
    this.nav.clear();
    this.reloadFiles();
  }

  /**
   * Rilegge l'elenco dei file di un progetto riaperto, anche con altri formati: quello vecchio non resta mentre arriva
   * il nuovo, perché sceglierebbe la vista iniziale tra viste che non ci sono più.
   */
  private reloadFiles(): void {
    this.files.set(undefined);
    this.files.reload();
  }

  protected setTheme(choice: unknown): void {
    // Un clic sul tema già scelto lo deselezionerebbe: la scelta resta quella.
    if (THEMES.includes(choice as ThemeChoice)) this.theme.choice.set(choice as ThemeChoice);
  }

  protected setLang(lang: unknown): void {
    if (LANGS.includes(lang as Lang)) this.i18n.lang.set(lang as Lang);
  }

  protected projectOpened(): void {
    this.project.reload();
  }

  private readonly layoutStore = inject(LayoutStore);
  protected readonly closing = signal(false);
  /** Dove parte il selettore dopo aver chiuso un progetto: la cartella che lo contiene. */
  protected readonly pickerStart = signal<string | undefined>(undefined);

  /**
   * Chiude il progetto e torna al selettore della cartella, per aprirne un altro (Requisito 7; ADR-002 D2). Prima si
   * inviano le modifiche del layout ancora in attesa, che dopo la chiusura il server rifiuterebbe.
   */
  protected async closeProject(): Promise<void> {
    const folder = this.info()?.folder;
    this.closing.set(true);
    try {
      this.graph()?.flushLayout();
      await this.layoutStore.idle();
      const closed = await firstValueFrom(this.http.delete<ProjectInfo>('/api/project'));
      // Il progetto chiuso sparisce subito, con l'elenco dei file: la vista iniziale non torna nell'indirizzo.
      this.pickerStart.set(folder ? parentFolder(folder) : undefined);
      this.project.set(closed);
      this.nav.clear();
    } catch {
      // Se la chiusura non riesce, lo stato vero lo dice il server.
      this.project.reload();
    } finally {
      this.closing.set(false);
    }
  }
}

/** La cartella che contiene `folder`, con i separatori di POSIX o di Windows; nessuna per la radice. */
export function parentFolder(folder: string): string | undefined {
  const trimmed = folder.replace(/[\\/]+$/, '');
  const i = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (i < 0) return undefined;
  const parent = trimmed.slice(0, i);
  // `/progetto` → `/`, `C:\progetto` → `C:\`.
  return parent === '' || /^[A-Za-z]:$/.test(parent) ? trimmed.slice(0, i + 1) : parent;
}

/**
 * La vista iniziale di un progetto: la prima cartella con una gerarchia, cioè con documenti di un tipo che contiene
 * elementi autonomi (`requirements/`, `specs/`), altrimenti il primo documento con più elementi di quel tipo
 * (`requirements.md`), altrimenti la vista d'insieme.
 */
function homeView(files: FilesResponse, format: FormatNotation): string {
  const hierarchy = (type: string | undefined) => !!type && format.hasAutonomous(type);
  const folder = files.folders.find(
    (f) =>
      !f.element && files.files.some((x) => x.path.startsWith(`${f.path}/`) && hierarchy(x.type)),
  );
  const document = files.files.find((f) => f.entries?.length && f.view && hierarchy(f.type));
  return folder?.view ?? document?.view ?? 'all';
}
