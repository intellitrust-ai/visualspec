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
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import { FileList } from './files/file-list';
import { documentOf, fileTree, nodeForPlace } from './files/file-tree';
import { GraphView } from './graph/graph-view';
import { ALL_OVERVIEW, Navigation, type OverviewOptions, type Place } from './navigation';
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
    SelectButton,
    Tag,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly nav = inject(Navigation);

  protected readonly health = httpResource<HealthResponse>(() => '/api/health');
  protected readonly version = valueOf(this.health);
  protected readonly project = httpResource<ProjectInfo>(() => '/api/project');
  protected readonly info = valueOf(this.project);
  protected readonly files = httpResource<FilesResponse>(() =>
    this.info()?.folder ? '/api/files' : undefined,
  );
  protected readonly tree = computed(() => {
    const files = valueOf(this.files)();
    return files ? fileTree(files, this.info()?.specRoot ?? '') : [];
  });

  protected readonly place = this.nav.place;
  protected readonly entry = computed(() => nodeForPlace(this.tree(), this.place())?.data);
  /** Il file della vista documento, per il selettore Grafo / Documento. */
  protected readonly documentPath = computed(() => {
    const p = this.place();
    return p?.path ?? (p?.view ? documentOf(this.tree(), p.view) : undefined);
  });

  private readonly viewResource = httpResource<View>(() => {
    const p = this.place();
    if (!p || p.mode !== 'graph' || !p.view || !this.info()?.folder) return undefined;
    const params: Record<string, string> = { id: p.view };
    if (p.view === 'all') {
      const o = p.overview ?? ALL_OVERVIEW;
      for (const k of ['requirements', 'adrs', 'plans'] as const) if (!o[k]) params[k] = '0';
    }
    return { url: '/api/view', params };
  });
  /** L'ultima vista ricevuta: resta disegnata mentre arriva la successiva. */
  protected readonly view = linkedSignal<View | undefined, View | undefined>({
    source: valueOf(this.viewResource),
    computation: (v, previous) => v ?? previous?.value,
  });
  protected readonly viewLoading = this.viewResource.isLoading;
  protected readonly viewError = computed(() => (this.viewResource.error() ? true : false));

  /** L'elemento selezionato nella vista grafica (il pannello di dettaglio arriva con la tappa 5). */
  protected readonly selected = signal<string | null>(null);
  protected readonly selectedNode = computed(() => {
    const id = this.selected();
    return id ? this.view()?.nodes.find((n) => n.id === id) : undefined;
  });

  protected readonly modes = [
    { label: 'Grafo', value: 'graph' },
    { label: 'Documento', value: 'document' },
  ];

  protected readonly overviewOptions: { key: keyof OverviewOptions; label: string }[] = [
    { key: 'requirements', label: 'Requisiti' },
    { key: 'adrs', label: 'ADR' },
    { key: 'plans', label: 'Piani' },
  ];
  protected readonly allOverview = ALL_OVERVIEW;

  private readonly graph = viewChild(GraphView);

  constructor() {
    // Senza un luogo nell'indirizzo si apre la vista dei requisiti, o la vista d'insieme se non ci sono requisiti.
    effect(() => {
      const files = valueOf(this.files)();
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

  protected setMode(mode: Place['mode']): void {
    const p = this.place();
    const path = this.documentPath();
    if (!p || p.mode === mode) return;
    this.open({ ...p, mode, ...(path ? { path } : {}) });
  }

  protected setOverview(key: keyof OverviewOptions, value: boolean): void {
    const p = this.place();
    if (p) this.nav.replace({ ...p, overview: { ...(p.overview ?? ALL_OVERVIEW), [key]: value } });
  }

  protected projectOpened(): void {
    this.project.reload();
  }
}
