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

/** The value of a resource, `undefined` while loading or if the request failed (`value()` throws an error). */
export const valueOf = <T>(r: HttpResourceRef<T | undefined>) =>
  computed(() => (r.hasValue() ? r.value() : undefined));

/** The warnings that report a duplicate: the element they name is the other one, the one that counts. */
const DUPLICATES = new Set<Warning['kind']>([
  'duplicate-requirement',
  'duplicate-adr',
  'duplicate-plan',
  'duplicate-decision',
]);

interface ViewRequest {
  url: string;
  params: Record<string, string>;
}

const sameRequest = (a: ViewRequest | undefined, b: ViewRequest | undefined) =>
  a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));

/** The same place, apart from the selected element: selecting a node does not lead elsewhere. */
const sameSpot = (a: Place | undefined, b: Place | undefined) =>
  a === b || (!!a && !!b && encodePlace({ ...a, focus: '' }) === encodePlace({ ...b, focus: '' }));

/**
 * The application shell (Requirement 4): search and warnings at the top, file list on the left, chosen view in the
 * centre and, in the graph view, the detail of the selected element on the right.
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
  /** The description of the project's format, for all the components that show it (ADR-012 D3). */
  private readonly description = inject(Format);
  private readonly http = inject(HttpClient);
  private readonly title = inject(Title);
  protected readonly t = this.i18n.t;
  protected readonly langs = LANGS.map((value) => ({ value, label: value.toUpperCase() }));
  protected readonly theme = inject(Theme);
  protected readonly themes = THEMES;
  /** The theme switch icons (Lucide `monitor`, `sun` and `moon`, ISC licence), written here without the library. */
  protected readonly themeIcons: Record<ThemeChoice, string> = {
    system:
      'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8 21h8 M12 17v4',
    light:
      'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M12 2v2 M12 20v2 M4.93 4.93l1.41 1.41 M17.66 17.66l1.41 1.41 M2 12h2 M20 12h2 M6.34 17.66l-1.41 1.41 M19.07 4.93l-1.41 1.41',
    dark: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z',
  };

  protected readonly health = httpResource<HealthResponse>(() => '/api/health');
  protected readonly version = valueOf(this.health);
  /** The project, with the format description in the interface language: reread when it changes (ADR-012 D3). */
  protected readonly project = httpResource<ProjectInfo>(() => ({
    url: '/api/project',
    params: { lang: this.i18n.lang() },
  }));
  /**
   * The shown project. While it is reread for another language the previous one stays: the new request would empty
   * the resource, and the page would remove file list and views, losing selection and frame (Requirement 18).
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
   * The project whose file list is read: the same project reread after a notice does not change, and the shown list
   * stays until the new one arrives. A new request, instead, would empty it.
   */
  private readonly filesOf = computed(() => {
    const info = this.info();
    return info?.folder && !info.format?.choose ? `${info.folder}\n${info.format?.id ?? ''}` : '';
  });
  /** The file list; absent while the project awaits the choice of the format (Requirement 20.3). */
  protected readonly files = httpResource<FilesResponse>(() =>
    this.filesOf() ? '/api/files' : undefined,
  );
  protected readonly filesValue = valueOf(this.files);
  /** After a notice (ADR-008 D4) project, files and view are reread, even if one of their requests is in flight. */
  private readonly projectReload = reloader(this.project);
  private readonly filesReload = reloader(this.files);
  protected readonly tree = computed(() => {
    const files = this.filesValue();
    return files ? fileTree(files, this.t().views) : [];
  });

  /** The project's format (Requirement 20.3). */
  protected readonly format = computed(() => this.info()?.format);
  /** The format names, for the warnings that name them. */
  protected readonly formatNames = computed(() =>
    Object.fromEntries((this.format()?.available ?? []).map((f) => [f.id, f.name])),
  );
  /** The format in use, as shown in the header. */
  protected readonly formatName = computed(() => {
    const f = this.format();
    return f && !f.choose && f.id ? formatName(f.id, f) : '';
  });
  /** The format choice opened by the header command or by a warning. */
  protected readonly choosingFormats = signal(false);
  /** The format choice is shown instead of the project: asked for by the user, or needed (ambiguous detection). */
  protected readonly showChooser = computed(
    () => !!this.format()?.choose || (this.choosingFormats() && !!this.format()),
  );

  protected readonly place = this.nav.place;
  /** The file list entry of the current place. */
  protected readonly entryNode = computed(() => nodeForPlace(this.tree(), this.place()) ?? null);
  protected readonly entry = computed(() => this.entryNode()?.data);
  /** The file of the document view, for the Graph / Document switch. */
  protected readonly documentPath = computed(() => {
    const p = this.place();
    return p?.path ?? (p?.view ? documentOf(this.tree(), p.view) : undefined);
  });
  protected readonly isDiagram = computed(() => !!this.documentPath()?.endsWith('.mermaid'));
  /**
   * Where to take the document view: it changes only with the place, so each visit is reached once. Going back to a
   * document with Back / Forward, the point where it was being read.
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
   * The view request: it changes only if the view, the overview options or the filters change, not the centred
   * element, so moving within the same view does not recompute it.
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
   * The last view received: it stays drawn while the next arrives, but not if the request fails (the previous view
   * would show under the error message).
   */
  protected readonly view = linkedSignal<View | null | undefined, View | undefined>({
    source: () => (this.viewResource.error() ? null : this.viewValue()),
    computation: (v, previous) => (v === null ? undefined : (v ?? previous?.value)),
  });
  /**
   * The place and frame reached by the graph view, with the options computed from them. While the new place's view
   * loads, the previous value stays, so the new place does not apply to the old view still drawn.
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
   * Where to take the graph view: element and frame of the current place. For the same place the object stays the
   * same: that is how the graph view recognises a view received again (e.g. with other filters).
   */
  protected readonly graphPlace = computed(() => this.reached().options);
  protected readonly viewLoading = this.viewResource.isLoading;
  protected readonly viewError = computed(() => (this.viewResource.error() ? true : false));

  /**
   * The graph view of the place. It is a `computed` because it notifies only when the view changes: `linkedSignal`
   * recomputes at every notification of the source, and selecting a node changes the place but not the view.
   */
  private readonly graphViewId = computed(() =>
    this.place()?.mode === 'graph' ? this.place()?.view : undefined,
  );

  /**
   * The element selected in the graph view, whose detail is shown (Requirement 10). It is reset when the view changes:
   * the new view, once drawn, reports its selection.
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
   * The overview options (Requirement 3): one per element type of the format that is not a part, with its name; parts
   * follow their container.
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
  /** Grows when the layout of the shown view changed elsewhere (ADR-008): the graph view uses the one received. */
  protected readonly layoutRevision = signal(0);
  /** The shown document or view no longer exists (ADR-008 D4): the user is told. */
  protected readonly removed = signal<{ kind: 'document' | 'view'; name: string } | null>(null);
  /**
   * The place shown when the last document changes arrived: if its document or view disappears, it was deleted. A
   * place that never existed (a wrong address) shows the error instead.
   */
  private noticePlace: Place | undefined;

  constructor() {
    // The description arrives with the project, in the interface language; while the project is reread the previous
    // one stays, so the views do not lose names and colours.
    effect(() => {
      const info = this.info();
      if (info) this.description.description.set(info.description);
    });
    // Leaving a place, the document's reading point or the graph view's frame is remembered, if it is the place's
    // (while another view arrives, the one drawn is still the old one).
    this.nav.snapshot = () => {
      const p = this.place();
      if (p?.mode === 'document') {
        const reading = this.documentView()?.reading();
        return reading ? { reading } : {};
      }
      const viewport = this.view()?.id === p?.view ? this.graph()?.currentViewport() : undefined;
      return viewport ? { viewport } : {};
    };
    // The project name in the tab title, to tell apart several projects open in several tabs.
    effect(() => {
      const name = this.info()?.name;
      this.title.setTitle(name ? `${name} · VisualSpec` : 'VisualSpec');
    });
    // Without a place in the address the requirements view opens, or the overview if there are no requirements.
    effect(() => {
      const files = this.filesValue();
      if (!files || this.place()) return;
      untracked(() => this.goHome(files));
    });

    // Auto refresh (ADR-008 D4): only what is shown is requested again; view, frame and selection stay, because the
    // place does not change.
    onNotice(this.live.documents, () => {
      this.noticePlace = this.place();
      // The reread project gives the formats (they change with the documents) and, after a reconnection, whether
      // another project was opened (below).
      this.projectReload.reload();
      this.filesReload.reload();
      if (this.viewRequest()) this.viewReload.reload();
    });
    onNotice(this.live.layout, (change) => {
      this.filesReload.reload(); // the number of orphan entries
      const p = this.place();
      const shown = p?.mode === 'graph' ? p.view : undefined;
      if (!shown || !this.viewRequest()) return;
      if (change.views !== null && !change.views.includes(shown)) return;
      this.layoutRevision.update((n) => n + 1);
      this.viewResource.reload();
    });
    // Another tab opened or closed a project: the server has only one (Requirement 7).
    onNotice(this.live.opening, () => {
      this.nav.clear();
      this.project.reload();
      this.reloadFiles(); // same address, another project
    });

    // The open project differs from the shown one (e.g. changed while the connection was down): the place belonged
    // to the previous project.
    let shownFolder: string | null | undefined;
    effect(() => {
      const folder = this.info()?.folder;
      if (folder === undefined) return;
      const before = shownFolder;
      shownFolder = folder;
      if (before !== undefined && before !== folder) untracked(() => this.nav.clear());
    });

    // The shown document was deleted: the user is told and the initial view comes back.
    effect(() => {
      const files = this.filesValue();
      const place = this.place();
      const path = place?.path;
      if (!files || !path || files.files.some((f) => f.path === path)) return;
      // A list that arrived after the notice may be from before (see below for the view).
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
    // The same for a view that no longer exists (e.g. the ADR was deleted or renumbered).
    effect(() => {
      const error = this.viewResource.error();
      const place = this.place();
      const view = place?.view;
      const files = this.filesValue();
      if (!(error instanceof HttpErrorResponse) || error.status !== 404 || !view || !files) return;
      // A 404 that arrived after the notice may answer a request sent earlier, when the view did not exist yet (e.g.
      // just created on disk): the answer to the new request decides.
      if (this.viewReload.stale()) return;
      if (
        !sameSpot(
          place,
          untracked(() => this.noticePlace),
        )
      )
        return;
      // If the initial view itself is missing the error message stays: going back there would not help.
      if (view === homeView(files, this.description.notation())) return;
      untracked(() => {
        this.removed.set({ kind: 'view', name: view });
        this.goHome(files);
      });
    });
  }

  /** The initial view: the first folder with a hierarchy, or the overview. */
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
    // Leaving the diagram editor first saves the text it shows (ADR-004 D2); if it could not be saved the editor stays,
    // and says so (a second request to leave abandons the changes).
    const editor = this.diagramEditor();
    if (editor) void editor.leave().then((ok) => ok && go());
    else go();
  }

  /** A diagram block of the document view opens in the editor (ADR-004 D1). */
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

  /** Closing a block's editor goes back to the document view, on the block (ADR-004 D1). */
  protected closeEditor(): void {
    const p = this.place();
    if (!p) return;
    const next: Place = { ...p };
    delete next.edit;
    // To the block just edited, not to a reading point the entry might remember.
    this.nav.replace(next, null);
  }

  /** The path proposed for a new diagram, relative to the spec folder; `null` without the form. */
  protected readonly newDiagram = signal<string | null>(null);
  protected readonly newDiagramError = signal<string | null>(null);

  protected startNewDiagram(): void {
    this.newDiagramError.set(null);
    this.newDiagram.set(this.t().files.newDiagramName);
  }

  /** Creates a diagram file and opens it in the editor (Requirement 15). */
  protected async createDiagram(): Promise<void> {
    const name = (this.newDiagram() ?? '').trim().replace(/^\/+/, '');
    if (!name) return;
    // In the format folder, the root of the file list (ADR-012 D4).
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

  /** An external node opens its document's view, centred on the element (Requirement 4). */
  protected openExternal(node: ViewNode): void {
    this.open({ mode: 'graph', view: node.view, focus: node.id });
  }

  /**
   * An element named in the detail panel: if it is a node of the view it is centred there, otherwise its document's
   * view opens (Requirement 10).
   */
  protected relate(target: DetailTarget): void {
    const p = this.place();
    const node = this.view()?.nodes.find((n) => n.id === target.id);
    if (p && node && !node.external) this.open({ ...p, focus: target.id });
    else void this.goToElement(target.id, 'graph', target.view ?? node?.view);
  }

  /** The graph view of the panel element's document, centred on the element (Requirement 10). */
  protected openViewOf(d: ElementDetail): void {
    this.open({ mode: 'graph', view: d.view, focus: d.id });
  }

  /** The document holding the panel's element, from the point where it starts (Requirement 10). */
  protected openDocumentOf(d: ElementDetail): void {
    this.open({ mode: 'document', view: d.view, path: d.path, focus: d.id });
  }

  /** A link to another project file: its document view (Requirement 4.3). */
  protected openFile(path: string): void {
    this.open(this.documentAt(path));
  }

  /** The document view of a file, with the file's graph view for the Graph / Document switch. */
  private documentAt(path: string, line?: number): Place {
    const view = nodeForPlace(this.tree(), { mode: 'document', path })?.data?.place?.view;
    return { mode: 'document', path, ...(view ? { view } : {}), ...(line ? { line } : {}) };
  }

  protected openResult(r: SearchResult): void {
    this.open({ mode: 'graph', view: r.view, ...(r.path ? { path: r.path } : {}), focus: r.id });
  }

  /**
   * A warning leads to the element involved (Requirement 14); a warning without an element, or about a duplicate,
   * leads to the point of the document where it is.
   */
  protected async openWarning(w: Warning): Promise<void> {
    // Format warnings let the user choose it again (Requirement 20.3).
    if (w.kind === 'format-mismatch' || w.kind === 'invalid-settings') {
      this.choosingFormats.set(true);
      return;
    }
    if (w.element && !DUPLICATES.has(w.kind)) {
      if (await this.goToElement(w.element, 'graph')) return;
    }
    // `visualspec.layout` and `visualspec.settings` are not documents: their warnings lead nowhere.
    if (
      w.path &&
      !w.kind.startsWith('layout-') &&
      w.kind !== 'ignored-file' &&
      w.kind !== 'missing-documents-folder'
    )
      this.open(this.documentAt(w.path, w.line));
  }

  /**
   * Goes to an element in the graph view or in its document's document view. If the view is not known it asks the
   * server; returns `false` if the element does not exist. If the user went elsewhere in the meantime, it does not
   * move and returns `true`: the caller must not fall back to another destination.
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
   * The user selected a node of the graph view (Requirement 10): the node enters the place, with a new history entry
   * that starts from the current frame, so the view does not move and Back returns to the previous selection.
   * Removing the selection changes only the address.
   */
  protected choose(id: string | null): void {
    const p = this.place();
    if (!p || p.mode !== 'graph') return;
    // While another view arrives, the click is on a node of the old view still drawn: it is not the place's.
    if (this.view()?.id !== p.view) return;
    const next: Place = { ...p };
    delete next.focus;
    delete next.line;
    if (id) next.focus = id;
    const viewport = this.graph()?.currentViewport();
    const kept = viewport ? { viewport } : {};
    if (id) this.nav.go(next, kept);
    // We came from there: go back to it, instead of leaving two equal entries one after the other.
    else if (this.nav.cameFrom(next)) this.nav.retreat(kept);
    else this.nav.replace(next, kept);
  }

  /** Closing the detail panel removes the selection, even if the graph view has none. */
  protected closeDetail(): void {
    this.selected.set(null);
    this.graph()?.select(null);
    this.choose(null);
  }

  /**
   * The Graph / Document switch goes from the selected element to the same element in the other view
   * (Requirement 4.3): from the graph, to the selected element or the view's; from the document, to the element being
   * read.
   */
  protected setMode(value: unknown): void {
    if (value !== 'graph' && value !== 'document') return;
    const mode: Place['mode'] = value;
    const p = this.place();
    if (!p || p.mode === mode) return;
    // Without a selected node, the document is the file we came from (`design.md`, not the change's proposal), from
    // the view's element if it is there (an ADR of `decisions.md`).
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
   * The views of a container that is not an element: the overview, those of the folders and documents (ADR-012 D5).
   * The others have their element's identifier.
   */
  private isCollection(view: ViewId): boolean {
    return view === 'all' || view.startsWith('dir:') || view.startsWith('doc:');
  }

  /** Shows or excludes from the overview the elements of some types. */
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
   * The chosen format, or documents folder, is saved: the reread project is shown from the initial view.
   */
  protected formatChosen(info: ProjectInfo): void {
    this.choosingFormats.set(false);
    this.project.set(info);
    this.nav.clear();
    this.reloadFiles();
  }

  /**
   * Rereads the file list of a reopened project, also with other formats: the old one does not stay while the new one
   * arrives, because it would choose the initial view among views that no longer exist.
   */
  private reloadFiles(): void {
    this.files.set(undefined);
    this.files.reload();
  }

  protected setTheme(choice: unknown): void {
    // A click on the theme already chosen would deselect it: the choice stays.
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
  /** Where the picker starts after closing a project: the folder containing it. */
  protected readonly pickerStart = signal<string | undefined>(undefined);

  /**
   * Closes the project and goes back to the folder picker, to open another (Requirement 7; ADR-002 D2). First the
   * layout changes still pending are sent, which the server would reject after closing.
   */
  protected async closeProject(): Promise<void> {
    const folder = this.info()?.folder;
    this.closing.set(true);
    try {
      this.graph()?.flushLayout();
      await this.layoutStore.idle();
      const closed = await firstValueFrom(this.http.delete<ProjectInfo>('/api/project'));
      // The closed project disappears at once, with the file list: the initial view does not come back into the address.
      this.pickerStart.set(folder ? parentFolder(folder) : undefined);
      this.project.set(closed);
      this.nav.clear();
    } catch {
      // If closing fails, the server says the real state.
      this.project.reload();
    } finally {
      this.closing.set(false);
    }
  }
}

/** The folder containing `folder`, with POSIX or Windows separators; none for the root. */
export function parentFolder(folder: string): string | undefined {
  const trimmed = folder.replace(/[\\/]+$/, '');
  const i = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (i < 0) return undefined;
  const parent = trimmed.slice(0, i);
  // `/project` → `/`, `C:\project` → `C:\`.
  return parent === '' || /^[A-Za-z]:$/.test(parent) ? trimmed.slice(0, i + 1) : parent;
}

/**
 * The initial view of a project: the first folder with a hierarchy, that is with documents of a type that contains
 * autonomous elements (`requirements/`, `specs/`), otherwise the first document with several elements of that type
 * (`requirements.md`), otherwise the overview.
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
