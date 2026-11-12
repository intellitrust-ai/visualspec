import { httpResource, type HttpResourceRef } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type {
  FilesResponse,
  HealthResponse,
  ProjectInfo,
  View,
  ViewNode,
} from '@visualspec/protocol';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Message } from 'primeng/message';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Tag } from 'primeng/tag';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { FileList } from './files/file-list';
import { documentOf, fileTree, nodeForPlace } from './files/file-tree';
import { GraphView } from './graph/graph-view';
import { I18n, LANGS, type Lang } from './i18n';
import type { ShowOptions } from './graph/diagram';
import {
  ALL_OVERVIEW,
  Navigation,
  overviewParams,
  type OverviewOptions,
  type Place,
} from './navigation';
import { FolderPicker } from './project/folder-picker';

/** Il valore di una risorsa, `undefined` mentre carica o se la richiesta è fallita (`value()` lancia un errore). */
export const valueOf = <T>(r: HttpResourceRef<T | undefined>) =>
  computed(() => (r.hasValue() ? r.value() : undefined));

/** Il guscio dell'applicazione (Requisito 4): elenco dei file a sinistra, vista scelta a destra. */
@Component({
  selector: 'app-root',
  imports: [
    Button,
    Checkbox,
    FileList,
    FolderPicker,
    FormsModule,
    GraphView,
    Message,
    ProgressSpinner,
    Tag,
    HlmToggleGroupImports,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly nav = inject(Navigation);
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly langs = LANGS.map((value) => ({ value, label: value.toUpperCase() }));

  protected readonly health = httpResource<HealthResponse>(() => '/api/health');
  protected readonly version = valueOf(this.health);
  protected readonly project = httpResource<ProjectInfo>(() => '/api/project');
  protected readonly info = valueOf(this.project);
  protected readonly files = httpResource<FilesResponse>(() =>
    this.info()?.folder ? '/api/files' : undefined,
  );
  private readonly filesValue = valueOf(this.files);
  protected readonly tree = computed(() => {
    const files = this.filesValue();
    return files ? fileTree(files, this.info()?.specRoot ?? '', this.t().views) : [];
  });

  protected readonly place = this.nav.place;
  /** La voce dell'elenco dei file del luogo attuale. */
  protected readonly entryNode = computed(() => nodeForPlace(this.tree(), this.place()) ?? null);
  protected readonly entry = computed(() => this.entryNode()?.data);
  /** Il file della vista documento, per il selettore Grafo / Documento. */
  protected readonly documentPath = computed(() => {
    const p = this.place();
    return p?.path ?? (p?.view ? documentOf(this.tree(), p.view) : undefined);
  });

  private readonly viewResource = httpResource<View>(() => {
    const p = this.place();
    if (!p || p.mode !== 'graph' || !p.view || !this.info()?.folder) return undefined;
    const params = p.view === 'all' ? overviewParams(p.overview ?? ALL_OVERVIEW) : {};
    return { url: '/api/view', params: { id: p.view, ...params } };
  });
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
   * Dove portare la vista grafica: elemento e inquadratura del luogo attuale. Mentre la vista del luogo nuovo carica,
   * resta il valore precedente, così il luogo nuovo non si applica alla vista vecchia ancora disegnata.
   */
  protected readonly graphPlace = linkedSignal<
    { loading: boolean; place: Place | undefined; viewport: ShowOptions['viewport'] },
    ShowOptions
  >({
    source: () => ({
      loading: this.viewResource.isLoading(),
      place: this.place(),
      viewport: this.nav.viewport(),
    }),
    computation: ({ loading, place, viewport }, previous) =>
      loading && previous
        ? previous.value
        : { ...(place?.focus ? { focus: place.focus } : {}), ...(viewport ? { viewport } : {}) },
  });
  protected readonly viewLoading = this.viewResource.isLoading;
  protected readonly viewError = computed(() => (this.viewResource.error() ? true : false));

  /** L'elemento selezionato nella vista grafica (il pannello di dettaglio arriva con la tappa 5). */
  protected readonly selected = signal<string | null>(null);
  protected readonly selectedNode = computed(() => {
    const id = this.selected();
    return id ? this.view()?.nodes.find((n) => n.id === id) : undefined;
  });

  protected readonly modes = computed(() => [
    { label: this.t().modes.graph, value: 'graph' },
    { label: this.t().modes.document, value: 'document' },
  ]);

  protected readonly overviewOptions = computed(() =>
    (['requirements', 'adrs', 'plans'] as const).map((key) => ({
      key,
      label: this.t().overview[key],
    })),
  );
  protected readonly allOverview = ALL_OVERVIEW;

  private readonly graph = viewChild(GraphView);

  constructor() {
    // Senza un luogo nell'indirizzo si apre la vista dei requisiti, o la vista d'insieme se non ci sono requisiti.
    effect(() => {
      const files = this.filesValue();
      if (!files || this.place()) return;
      const view = files.views.includes('requirements') ? 'requirements' : files.views[0];
      if (view)
        this.nav.replace({
          mode: 'graph',
          view,
          ...(view === 'all' ? { overview: ALL_OVERVIEW } : {}),
        });
    });
    effect(() => {
      this.view();
      this.selected.set(null);
    });
  }

  protected open(place: Place): void {
    this.nav.go(place, this.graph()?.currentViewport());
  }

  /** Un nodo esterno apre la vista del suo documento, centrata sull'elemento (Requisito 4). */
  protected openExternal(node: ViewNode): void {
    this.open({ mode: 'graph', view: node.view, focus: node.id });
  }

  protected setMode(value: unknown): void {
    if (value !== 'graph' && value !== 'document') return;
    const mode: Place['mode'] = value;
    const p = this.place();
    const path = this.documentPath();
    if (!p || p.mode === mode) return;
    this.open({ ...p, mode, ...(path ? { path } : {}) });
  }

  protected setOverview(key: keyof OverviewOptions, value: boolean): void {
    const p = this.place();
    if (p) this.nav.replace({ ...p, overview: { ...(p.overview ?? ALL_OVERVIEW), [key]: value } });
  }

  protected setLang(lang: unknown): void {
    if (LANGS.includes(lang as Lang)) this.i18n.lang.set(lang as Lang);
  }

  protected projectOpened(): void {
    this.project.reload();
  }
}
