import { dia, linkTools, shapes, type anchors } from '@joint/core';
import type {
  LinkRoute,
  LinkShape,
  NodePosition,
  View,
  RelationKindName,
  ViewFrame,
  ViewId,
  ViewLayout,
  ViewLink,
  ViewNode,
} from '@visualspec/protocol';
import { placeNew } from './incremental';
import {
  directionOf,
  elkGraph,
  readLayout,
  shapesLayout,
  type Direction,
  type Point,
} from './layout';
import { MESSAGES, type NotationText } from '../i18n';
import type { LayoutEngine } from './layout-engine';
import {
  FONT,
  LIGHT_COLORS,
  formatNotation,
  linkStyle,
  nodeShape,
  type FormatNotation,
  type Measure,
  type NodeShape,
  type NotationColors,
} from './notation';
import {
  anchorAt,
  anchorOffset,
  crossesBoxes,
  elkShape,
  formatAnchor,
  orthogonalRoute,
  parseAnchor,
  type Anchor,
  type Box,
} from './shapes';

/**
 * La vista grafica disegnata con JointJS (ADR-003). È il confine della libreria (ADR-003 D3): il resto del client
 * passa una `View` e riceve gli eventi qui sotto, senza vedere i tipi di JointJS; le modifiche del layout escono nel
 * formato di ADR-001.
 *
 * Regola per le prestazioni (ADR-005 D3): durante un trascinamento non si chiama nessun evento verso Angular. Gli
 * eventi arrivano solo per azioni che cambiano lo stato del guscio: selezione, apertura di un'altra vista, e le
 * modifiche del layout, raccolte e inviate poco dopo la fine di un'azione dell'utente.
 */
export interface DiagramEvents {
  /**
   * Un nodo del documento è stato selezionato, oppure la selezione è stata tolta (`null`). `user` dice che l'ha fatto
   * l'utente con un clic, non il programma (es. aprendo la vista su un elemento).
   */
  select(id: string | null, user?: boolean): void;
  /** È stato scelto un nodo esterno: si apre la vista del suo documento (Requisito 4). */
  open(node: ViewNode): void;
  /** Modifiche del layout da salvare (Requisito 5; ADR-007 D2 e D3). */
  layout(change: LayoutChange): void;
  /** Il modo del layout della vista disegnata: fissata (`manual`) oppure automatica, nella sua direzione. */
  mode(mode: LayoutMode): void;
  /** Il collegamento selezionato per modificarne la forma, o nessuno (Requisito 5). */
  link(selection: LinkSelection | null): void;
  /** C'è una modifica del layout in attesa di essere inviata: una sola volta, finché non parte (`layout`). */
  unsaved(): void;
}

/**
 * Voci del layout di una vista da salvare: con `replace` la vista viene fissata per intero (ADR-007 D2). L'inquadratura
 * da sola non la fissa.
 */
export interface LayoutChange {
  view: ViewId;
  replace: boolean;
  nodes: Record<string, NodePosition>;
  links: Record<string, LinkShape>;
  frame?: ViewFrame;
}

/** Il modo del layout di una vista (ADR-007 D2): manuale, cioè fissata, oppure automatico in una direzione. */
export type LayoutMode = 'manual' | Direction;

export interface LinkSelection {
  key: string;
  route: LinkRoute;
}

/** Zoom e spostamento della vista, per tornare alla stessa inquadratura. */
export interface Viewport {
  scale: number;
  tx: number;
  ty: number;
}

export interface ShowOptions {
  /** Elemento da selezionare (Requisiti 4 e 10). */
  focus?: string;
  /** Inquadratura da ripristinare, ad esempio tornando alla vista precedente. */
  viewport?: Viewport;
  /**
   * Il layout della vista è cambiato altrove (un'altra scheda, il file modificato da fuori; ADR-008): vale quello
   * ricevuto, anche ridisegnando la stessa vista.
   */
  serverLayout?: boolean;
}

const MIN_SCALE = 0.05;
/** Sotto questa scala il testo dei nodi non si legge più: una vista aperta su un elemento si centra su di esso. */
const READABLE_SCALE = 0.5;
/**
 * Sotto questa scala una vista intera non serve neanche come panoramica, perché i nodi si vedono appena: senza un
 * elemento da mostrare si adatta a un suo lato (Requisito 4).
 */
const OVERVIEW_SCALE = 0.25;
const MAX_SCALE = 3;
const ARROW = 'M 9 -4.5 0 0 9 4.5 z';
/** Attesa dopo l'ultima modifica prima di inviarla: le modifiche ravvicinate vanno insieme (ADR-001 D3). */
const SAVE_DELAY = 300;
/**
 * Attesa per l'inquadratura, più lunga: chi sposta e ingrandisce la vista fa molti gesti di fila, e ognuno cambierebbe
 * il file (ADR-001 D3).
 */
const FRAME_SAVE_DELAY = 1500;
const MANHATTAN = { name: 'manhattan', args: { padding: 12, maxAllowedDirectionChange: 90 } };
/** Il percorso ad angoli retti del trascinamento: una piega a metà strada tra i due nodi. */
const RIGHT_ANGLE = { name: 'rightAngle', args: { margin: 12 } };

export class Diagram {
  private readonly graph = new dia.Graph({}, { cellNamespace: shapes });
  private readonly paper: dia.Paper;
  private nodes = new Map<string, ViewNode>();
  private selected: string | null = null;
  /**
   * Gli altri nodi selezionati, con Shift, ⌘ o Ctrl e un clic o con il riquadro (Requisito 5): si spostano insieme al
   * nodo selezionato. Non fanno parte del luogo e non aprono il pannello di dettaglio, che resta di `selected`.
   */
  private group = new Set<string>();
  private matched: ReadonlySet<string> = new Set();
  private request = 0;
  private pan: { x: number; y: number; tx: number; ty: number } | undefined;
  private drag: Drag | undefined;
  /** Il riquadro di selezione, tracciato con Shift sullo sfondo: il punto di partenza e il suo disegno. */
  private lasso: { x: number; y: number; el: HTMLElement } | undefined;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  /** Chi aspetta la fine di un trascinamento o di uno spostamento della vista per ridisegnare (ADR-008 D4). */
  private gestureWaiters: (() => void)[] = [];
  /** La vista disegnata, e se è fissata: allora `saved` è il suo layout come è stato salvato. */
  private viewId: ViewId | undefined;
  private fixedView = false;
  private saved: ViewLayout | undefined;
  /** La direzione del layout automatico della vista disegnata (ADR-007 D1). */
  private direction: Direction = 'down';
  /** Nodi e collegamenti modificati dall'utente e non ancora inviati. */
  private readonly dirtyNodes = new Set<string>();
  private readonly dirtyLinks = new Set<string>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private selectedLink: string | null = null;
  private readonly onWheel = (e: WheelEvent) => this.wheel(e);
  private readonly resizes: ResizeObserver | undefined;
  private size = { width: 0, height: 0 };
  /** L'inquadratura salvata della vista disegnata (Requisito 5), e se quella attuale è ancora da inviare. */
  private savedFrame: ViewFrame | undefined;
  private dirtyFrame = false;
  /**
   * La vista appena aperta è stata inquadrata e l'utente non l'ha ancora toccata: se la tela cambia dimensione (il
   * pannello di dettaglio che si apre o si chiude dopo il disegno) l'inquadratura si rifà. Vale l'elemento da
   * selezionare, o `null`; `undefined` quando non c'è nulla da rifare.
   */
  private framing: string | null | undefined;

  constructor(
    private readonly host: HTMLElement,
    private readonly engine: LayoutEngine,
    private readonly events: DiagramEvents,
    private readonly measure: Measure,
  ) {
    this.paper = new dia.Paper({
      el: host,
      model: this.graph,
      cellViewNamespace: shapes,
      width: '100%',
      height: '100%',
      gridSize: 1,
      async: false,
      frozen: true,
      background: { color: LIGHT_COLORS.background },
      // Si spostano i nodi; i collegamenti si modificano con gli strumenti del collegamento selezionato.
      interactive: (view: dia.CellView) => (view.model.isElement() ? { elementMove: true } : false),
      defaultConnectionPoint: { name: 'boundary', args: { stroke: false } },
      defaultConnector: { name: 'rounded', args: { radius: 6 } },
      clickThreshold: 3,
    });
    this.paper.on('element:pointerclick', (v: dia.ElementView, e: dia.Event) => {
      this.chooseLink(null);
      this.click(String(v.model.id), adds(e));
    });
    this.paper.on('blank:pointerclick', (e: dia.Event) => {
      // Con Shift un clic sullo sfondo è un riquadro vuoto: la selezione resta.
      if (adds(e)) return;
      this.chooseLink(null);
      const grouped = this.group.size > 0;
      this.group.clear();
      if (this.selected === null) {
        if (grouped) this.paint();
      } else this.choose(null, true);
    });
    this.paper.on('link:pointerclick', (v: dia.LinkView) => this.chooseLink(String(v.model.id)));
    // Gli strumenti del collegamento cambiano snodi ed estremi con `ui`: le modifiche del codice non hanno `ui`.
    this.graph.on(
      'change:vertices change:source change:target',
      (cell: dia.Cell, _value: unknown, opt: { ui?: boolean }) => {
        if (opt.ui && cell.isLink()) this.touchLink(String(cell.id));
      },
    );
    // Dopo un gesto dell'utente l'inquadratura è la sua: non la si rifà più.
    this.paper.on('cell:pointerdown blank:pointerdown', () => (this.framing = undefined));
    this.paper.on('element:pointerdown', (v: dia.ElementView) => this.dragStart(v.model));
    this.paper.on('element:pointermove', () => this.dragMove());
    this.paper.on('element:pointerup', () => {
      this.dragEnd();
      this.gestureEnded();
    });
    this.paper.on('blank:pointerdown', (e: dia.Event) => {
      if (adds(e)) return this.lassoStart(e.clientX ?? 0, e.clientY ?? 0);
      const { tx, ty } = this.paper.translate();
      this.pan = { x: e.clientX ?? 0, y: e.clientY ?? 0, tx, ty };
    });
    this.paper.on('blank:pointermove', (e: dia.Event) => {
      if (this.lasso) this.lassoMove(e.clientX ?? 0, e.clientY ?? 0);
      else if (this.pan) {
        this.paper.translate(
          this.pan.tx + (e.clientX ?? 0) - this.pan.x,
          this.pan.ty + (e.clientY ?? 0) - this.pan.y,
        );
      }
    });
    this.paper.on('blank:pointerup', (e: dia.Event) => {
      if (this.lasso) this.lassoEnd(e.clientX ?? 0, e.clientY ?? 0);
      const pan = this.pan;
      this.pan = undefined;
      const { tx, ty } = this.paper.translate();
      if (pan && (pan.tx !== tx || pan.ty !== ty)) this.frameChanged();
      this.gestureEnded();
    });
    host.addEventListener('wheel', this.onWheel, { passive: false });
    host.ownerDocument.defaultView?.addEventListener('keydown', this.onKey);
    this.size = { width: host.clientWidth, height: host.clientHeight };
    if (typeof ResizeObserver !== 'undefined') {
      this.resizes = new ResizeObserver(() => this.resized());
      this.resizes.observe(host);
    }
  }

  /**
   * Disegna una vista: misura i nodi, calcola il layout automatico nel web worker e crea le celle (ADR-007 D1), poi
   * porta la vista nel luogo chiesto (`apply`). Restituisce `false` se nel frattempo è stata chiesta un'altra vista.
   * Se il layout non si può calcolare la promessa è rifiutata, la tela resta vuota e `data-ready` vale `error`.
   * `text` sono le etichette nella lingua dell'interfaccia (Requisito 18), `colors` i colori del tema (Requisito 19),
   * `format` ciò che la descrizione del formato dice di tipi, stati e relazioni (ADR-012 D3).
   */
  async show(
    view: View,
    options: ShowOptions = {},
    text: NotationText = MESSAGES.it.notation,
    colors: NotationColors = LIGHT_COLORS,
    format: FormatNotation = formatNotation(undefined),
  ): Promise<boolean> {
    const request = ++this.request;
    // Un aggiornamento non interrompe un trascinamento: la vista si ridisegna alla sua fine (ADR-008 D4; ADR-005 D3).
    if (this.drag || this.pan || this.lasso) {
      await new Promise<void>((ok) => this.gestureWaiters.push(ok));
      if (request !== this.request) return false;
    }
    // Le modifiche della vista precedente partono prima che la si sostituisca.
    this.flush();
    this.host.dataset['ready'] = 'false';
    const shapesById = new Map(
      view.nodes.map((n) => [n.id, nodeShape(n, this.measure, format, text, colors)]),
    );
    const sizes = new Map(
      [...shapesById].map(([id, s]) => [id, { width: s.width, height: s.height }]),
    );
    // Ridisegnando la stessa vista (altri filtri, altra lingua, ripristino del layout automatico) vale lo stato del
    // layout di questo disegno, che comprende le modifiche appena fatte; una vista nuova porta il suo layout salvato.
    const same = view.id === this.viewId && !options.serverLayout;
    // Ridisegnando la stessa vista restano selezionati anche gli altri nodi del gruppo, se ci sono ancora.
    const group = view.id === this.viewId ? [...this.group] : [];
    const saved = same ? (this.fixedView ? this.saved : undefined) : view.layout;
    const direction = same ? this.direction : directionOf(view, format);
    const frame = same ? this.savedFrame : view.frame;

    const positions = new Map<string, Point>();
    const shapesOf = new Map<string, LinkShape>();
    /** Nodi e collegamenti che la vista fissata non conosceva: si posizionano qui e si salvano subito (ADR-007 D3). */
    let fresh: string[] = [];
    if (saved) {
      for (const n of view.nodes) {
        if (Object.hasOwn(saved.nodes, n.id)) positions.set(n.id, saved.nodes[n.id]!);
      }
      for (const l of view.links) {
        if (Object.hasOwn(saved.links, l.key)) shapesOf.set(l.key, saved.links[l.key]!);
      }
      fresh = view.nodes.filter((n) => !positions.has(n.id)).map((n) => n.id);
      if (fresh.length) {
        const placed = new Map<string, Box>();
        for (const [id, p] of positions) placed.set(id, { ...p, ...sizes.get(id)! });
        const added = placeNew({
          direction,
          placed,
          sizes: new Map(fresh.map((id) => [id, sizes.get(id)!])),
          links: view.links,
        });
        for (const [id, p] of added) positions.set(id, p);
      }
    } else {
      let result;
      try {
        result = await this.engine.layout(elkGraph(view, sizes, direction));
      } catch (e) {
        if (request !== this.request) return false;
        this.nodes = new Map();
        this.selected = null;
        this.group = new Set();
        this.selectedLink = null;
        this.viewId = undefined;
        this.fixedView = false;
        this.saved = undefined;
        this.direction = direction;
        this.graph.resetCells([]);
        this.host.dataset['view'] = view.id;
        this.host.dataset['ready'] = 'error';
        this.events.select(null);
        this.events.link(null);
        this.events.mode(direction);
        throw e;
      }
      if (request !== this.request) return false;
      const layout = readLayout(result, view);
      for (const [id, p] of layout.nodes) positions.set(id, p);
      const box = (id: string): Box => ({
        ...(positions.get(id) ?? { x: 0, y: 0 }),
        ...sizes.get(id)!,
      });
      for (const l of view.links) {
        const route = layout.links.get(l.key);
        if (route && sizes.has(l.from) && sizes.has(l.to))
          shapesOf.set(l.key, elkShape(route, box(l.from), box(l.to)));
      }
    }

    this.nodes = new Map(view.nodes.map((n) => [n.id, n]));
    this.selected = null;
    this.group = new Set(group.filter((id) => this.nodes.has(id)));
    const hadLink = this.selectedLink !== null;
    this.selectedLink = null;
    this.viewId = view.id;
    this.fixedView = !!saved;
    this.direction = direction;
    this.saved = saved && cloneLayout(saved);
    this.savedFrame = frame;
    const cells: dia.Cell[] = view.nodes.map((n) =>
      nodeCell(n, shapesById.get(n.id)!, positions.get(n.id) ?? { x: 0, y: 0 }),
    );
    /** In una vista fissata, i collegamenti senza forma salvata si instradano una volta (ADR-007 D3). */
    const unrouted: string[] = [];
    for (const l of view.links) {
      if (!this.nodes.has(l.from) || !this.nodes.has(l.to) || l.from === l.to) continue;
      const shape = shapesOf.get(l.key);
      if (saved && !shape && shapesLayout(l.kind)) unrouted.push(l.key);
      cells.push(linkCell(l, shape, text, colors, format));
    }
    this.paper.freeze();
    this.paper.drawBackground({ color: colors.background });
    this.graph.resetCells(cells);
    this.paper.unfreeze();
    this.mark(this.matched);

    if (unrouted.length) {
      for (const key of unrouted) this.reroute(this.graph.getCell(key) as dia.Link);
    }
    if (fresh.length || unrouted.length) {
      for (const id of fresh) this.dirtyNodes.add(id);
      for (const key of unrouted) this.dirtyLinks.add(key);
      this.flush();
    }

    this.place(options, true);
    this.host.dataset['view'] = view.id;
    this.host.dataset['fixed'] = String(this.fixedView);
    this.host.dataset['direction'] = direction;
    this.host.dataset['ready'] = 'true';
    if (hadLink) this.events.link(null);
    this.events.mode(this.fixedView ? 'manual' : direction);
    return true;
  }

  /**
   * La vista torna automatica nella direzione indicata (Requisito 5.1; ADR-007 D2): si dimenticano il layout salvato
   * e le modifiche non ancora inviate. Il chiamante la ridisegna con `show`, senza layout; se il server rifiuta, chiama
   * la funzione restituita, che rimette il layout salvato.
   */
  unfix(direction: Direction): () => void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    this.dirtyNodes.clear();
    this.dirtyLinks.clear();
    const before = {
      fixedView: this.fixedView,
      saved: this.saved,
      savedFrame: this.savedFrame,
      direction: this.direction,
    };
    this.fixedView = false;
    this.saved = undefined;
    this.savedFrame = undefined;
    this.dirtyFrame = false;
    this.direction = direction;
    // Se il server non riporta la vista automatica, si torna allo stato salvato: client e server restano d'accordo.
    return () => {
      ({
        fixedView: this.fixedView,
        saved: this.saved,
        savedFrame: this.savedFrame,
        direction: this.direction,
      } = before);
    };
  }

  /** Il layout manuale (ADR-007 D2): una vista automatica viene fissata così come è disegnata, come alla prima modifica. */
  fix(): void {
    if (!this.viewId || this.fixedView || this.host.dataset['ready'] !== 'true') return;
    this.flush(true);
  }

  /**
   * Il percorso del collegamento selezionato diventa diretto od ortogonale (Requisito 5), con la forma ricalcolata
   * subito (ADR-007 D4): diretto senza snodi, ortogonale instradato di nuovo (`reroute`).
   */
  setRoute(route: LinkRoute): void {
    const link = this.selectedLink ? this.graph.getCell(this.selectedLink) : undefined;
    if (!link?.isLink() || link.get('vsRoute') === route) return;
    if (route === 'straight') link.set({ vertices: [], vsRoute: route, router: routerOf(route) });
    else this.reroute(link);
    this.touchLink(String(link.id));
    this.events.link({ key: String(link.id), route });
  }

  /**
   * Invia subito le modifiche raccolte (ADR-001 D3). Alla prima modifica di una vista automatica la vista viene
   * fissata: si inviano tutti i nodi e tutti i collegamenti disegnati, con la forma calcolata (ADR-007 D2).
   */
  flush(force = false): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.viewId) return;
    const frame = this.dirtyFrame ? this.currentFrame() : undefined;
    this.dirtyFrame = false;
    if (frame) this.savedFrame = frame;
    if (!force && !this.dirtyNodes.size && !this.dirtyLinks.size) {
      // Solo l'inquadratura: la vista resta com'è, automatica o fissata.
      if (frame)
        this.events.layout({ view: this.viewId, replace: false, nodes: {}, links: {}, frame });
      return;
    }
    const replace = !this.fixedView;
    const nodes: Record<string, NodePosition> = {};
    const links: Record<string, LinkShape> = {};
    const nodeIds = replace
      ? this.graph.getElements().map((c) => String(c.id))
      : [...this.dirtyNodes];
    const linkIds = replace
      ? this.graph
          .getLinks()
          .filter(
            (l) =>
              shapesLayout(l.get('vsKind') as RelationKindName) ||
              this.dirtyLinks.has(String(l.id)),
          )
          .map((l) => String(l.id))
      : [...this.dirtyLinks];
    for (const id of nodeIds) {
      const cell = this.graph.getCell(id);
      if (!cell?.isElement()) continue;
      const p = cell.position();
      setEntry(nodes, id, { x: Math.round(p.x), y: Math.round(p.y) });
    }
    for (const id of linkIds) {
      const link = this.graph.getCell(id);
      if (link?.isLink()) setEntry(links, id, this.shapeOf(link));
    }
    this.dirtyNodes.clear();
    this.dirtyLinks.clear();
    const change: LayoutChange = {
      view: this.viewId,
      replace,
      nodes,
      links,
      ...(frame ? { frame } : {}),
    };
    this.saved = replace
      ? { nodes: { ...nodes }, links: { ...links } }
      : {
          nodes: { ...this.saved?.nodes, ...nodes },
          links: { ...this.saved?.links, ...links },
        };
    if (replace) {
      this.fixedView = true;
      this.host.dataset['fixed'] = 'true';
      this.events.mode('manual');
    }
    this.events.layout(change);
  }

  /**
   * Porta la vista già disegnata in un altro luogo (ad esempio tornando indietro sulla stessa vista): l'inquadratura
   * salvata se c'è, altrimenti l'elemento da centrare; la selezione diventa quell'elemento, o nessuna.
   */
  apply(options: ShowOptions): void {
    this.place(options, false);
  }

  private place(options: ShowOptions, drawn: boolean): void {
    const focus = options.focus && this.nodes.has(options.focus) ? options.focus : null;
    this.framing = undefined;
    if (options.viewport) {
      this.setViewport(options.viewport);
      // L'inquadratura ricordata può essere di prima che il pannello di dettaglio si aprisse: il nodo resta visibile.
      if (focus) this.reveal(focus);
    } else if (drawn) this.present(focus);
    else if (focus) this.center(focus);
    this.highlight(focus);
    // Il guscio deve sapere che cosa è selezionato, anche quando la selezione non viene da un clic.
    this.events.select(this.selected);
  }

  /**
   * Una vista appena aperta, dall'elenco dei file o da un nodo esterno, si mostra come l'utente l'ha lasciata
   * (Requisito 5); se l'elemento selezionato resta fuori, la vista scorre quanto basta a mostrarlo. Se l'utente non
   * l'ha mai spostata si mostra intera, e si centra sull'elemento solo se intera non si leggerebbe (Requisito 4);
   * senza un elemento, una vista così grande che intera i nodi si vedrebbero appena si adatta alla larghezza o
   * all'altezza, se così si legge, dall'angolo in alto a sinistra.
   */
  private present(focus: string | null): void {
    if (this.savedFrame) {
      this.setFrame(this.savedFrame);
      if (focus) this.reveal(focus);
    } else {
      this.fitContent();
      const s = this.paper.scale().sx;
      if (focus && s < READABLE_SCALE) this.center(focus, 1);
      else if (!focus && s < OVERVIEW_SCALE) this.fitSide();
    }
    this.framing = focus;
  }

  /**
   * Adatta la vista al suo lato che la lascia più grande, la larghezza o l'altezza, se così si legge, e la mostra
   * dall'angolo in alto a sinistra; altrimenti la lascia intera.
   */
  private fitSide(): void {
    const box = this.graph.getBBox();
    if (!box) return;
    const pad = { top: 56, right: 30, bottom: 30, left: 30 };
    const width = (this.host.clientWidth - pad.left - pad.right) / box.width;
    const height = (this.host.clientHeight - pad.top - pad.bottom) / box.height;
    const s = clamp(Math.min(1, Math.max(width, height)));
    if (s < READABLE_SCALE) return;
    this.paper.scale(s, s);
    this.paper.translate(pad.left - box.x * s, pad.top - box.y * s);
  }

  /** L'inquadratura attuale: lo zoom e il punto del diagramma nell'angolo in alto a sinistra della tela. */
  private currentFrame(): ViewFrame {
    const s = this.paper.scale().sx;
    const { tx, ty } = this.paper.translate();
    return { zoom: s, origin: [-tx / s, -ty / s] };
  }

  private setFrame(frame: ViewFrame): void {
    const s = clamp(frame.zoom);
    this.paper.scale(s, s);
    const [x, y] = frame.origin;
    this.paper.translate(-x * s, -y * s);
  }

  /** L'utente ha spostato o ingrandito la vista: l'inquadratura è sua, e si salva (Requisito 5). */
  private frameChanged(): void {
    this.framing = undefined;
    if (!this.viewId) return;
    this.dirtyFrame = true;
    this.scheduleSave();
  }

  /**
   * Seleziona un nodo ed evidenzia quelli collegati direttamente (Requisito 10), senza avvisare il guscio. Gli altri
   * nodi selezionati restano tali.
   */
  highlight(id: string | null): void {
    this.selected = id && this.graph.getCell(id) ? id : null;
    if (this.selected) this.group.delete(this.selected);
    this.paint();
  }

  /** Disegna la selezione: il nodo selezionato, quelli collegati a lui, gli altri nodi selezionati. */
  private paint(): void {
    const cell = this.selected ? (this.graph.getCell(this.selected) as dia.Element) : undefined;
    const related = new Set<string>();
    const links = new Set<string>();
    if (cell) {
      related.add(String(cell.id));
      for (const l of this.graph.getConnectedLinks(cell)) {
        links.add(String(l.id));
        related.add(String(l.source().id));
        related.add(String(l.target().id));
      }
    }
    for (const c of this.graph.getCells()) {
      const el = this.paper.findViewByModel(c)?.el;
      if (!el) continue;
      const id = String(c.id);
      const grouped = this.group.has(id);
      const on = c.isLink() ? links.has(id) : related.has(id) || grouped;
      el.classList.toggle('vs-selected', id === this.selected || grouped);
      el.classList.toggle('vs-related', !!cell && on && id !== this.selected && !grouped);
      el.classList.toggle('vs-dim', !!cell && !on);
    }
  }

  /** Evidenzia i nodi trovati dalla ricerca (Requisito 11), anche nelle viste disegnate dopo. */
  mark(ids: ReadonlySet<string>): void {
    this.matched = ids;
    for (const c of this.graph.getElements()) {
      this.paper.findViewByModel(c)?.el.classList.toggle('vs-match', ids.has(String(c.id)));
    }
  }

  /** Seleziona un nodo, o nessuno, come con un clic: il guscio riceve la selezione. */
  select(id: string | null): void {
    this.choose(id);
  }

  /** Porta un nodo al centro della vista. */
  center(id: string, scale?: number): void {
    const cell = this.graph.getCell(id);
    if (!cell?.isElement()) return;
    const s = clamp(scale ?? this.paper.scale().sx);
    const c = cell.getBBox().center();
    this.paper.scale(s, s);
    this.paper.translate(this.host.clientWidth / 2 - c.x * s, this.host.clientHeight / 2 - c.y * s);
  }

  /** Inquadra tutta la vista, su richiesta dell'utente: l'inquadratura si salva. */
  fit(): void {
    this.fitContent();
    this.frameChanged();
  }

  /** Inquadra tutta la vista, senza ingrandire oltre la dimensione reale. */
  private fitContent(): void {
    if (!this.graph.getElements().length) return;
    this.paper.transformToFitContent({
      // Sopra resta spazio per la barra degli strumenti, che sta sulla vista.
      padding: { top: 56, right: 30, bottom: 30, left: 30 },
      maxScale: 1,
      minScale: MIN_SCALE,
      useModelGeometry: true,
    });
  }

  zoom(factor: number): void {
    const s = clamp(this.paper.scale().sx * factor);
    this.paper.scaleUniformAtPoint(
      s,
      this.paper.clientToLocalPoint(
        this.host.getBoundingClientRect().left + this.host.clientWidth / 2,
        this.host.getBoundingClientRect().top + this.host.clientHeight / 2,
      ),
    );
    this.frameChanged();
  }

  /** Il nodo selezionato, o `null`. */
  selection(): string | null {
    return this.selected;
  }

  viewport(): Viewport {
    const { tx, ty } = this.paper.translate();
    return { scale: this.paper.scale().sx, tx, ty };
  }

  setViewport(v: Viewport): void {
    this.paper.scale(clamp(v.scale), clamp(v.scale));
    this.paper.translate(v.tx, v.ty);
  }

  destroy(): void {
    this.flush();
    this.request++;
    this.host.removeEventListener('wheel', this.onWheel);
    this.host.ownerDocument.defaultView?.removeEventListener('keydown', this.onKey);
    this.lasso?.el.remove();
    this.resizes?.disconnect();
    this.paper.remove();
  }

  // ---------- interazioni

  /**
   * La tela cambia dimensione, ad esempio quando si apre il pannello di dettaglio: la vista non si sposta, così resta
   * l'inquadratura scelta dall'utente (Requisito 10). Solo se il nodo selezionato resta fuori, la vista scorre quanto
   * basta a mostrarlo.
   */
  private resized(): void {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    const before = this.size;
    this.size = { width, height };
    // La prima misura, o una tela nascosta: non c'è nulla da mostrare.
    if (!before.width || !before.height || !width || !height) return;
    if (this.framing !== undefined) return this.present(this.framing);
    if (this.selected) this.reveal(this.selected);
  }

  /** Se il nodo esce dalla tela, la vista scorre quanto basta a mostrarlo. */
  private reveal(id: string): void {
    const cell = this.graph.getCell(id);
    if (!cell?.isElement()) return;
    const box = this.paper.localToPaperRect(cell.getBBox());
    const dx = shift(box.x, box.width, this.host.clientWidth);
    const dy = shift(box.y, box.height, this.host.clientHeight);
    if (dx || dy) {
      const { tx, ty } = this.paper.translate();
      this.paper.translate(tx + dx, ty + dy);
    }
  }

  /**
   * Un clic su un nodo. Con Shift, ⌘ o Ctrl (`add`) il nodo entra nella selezione o ne esce, anche se esterno
   * (Requisito 5); senza, un nodo esterno apre la sua vista e un nodo del documento diventa l'unico selezionato.
   */
  private click(id: string, add: boolean): void {
    const node = this.nodes.get(id);
    if (!node) return;
    if (add) return this.toggle(id);
    if (node.external) return this.events.open(node);
    const grouped = this.group.size > 0;
    this.group.clear();
    if (id !== this.selected) this.choose(id, true);
    else if (grouped) this.paint();
  }

  /** Aggiunge un nodo alla selezione o lo toglie. Il nodo selezionato tolto chiude il pannello di dettaglio. */
  private toggle(id: string): void {
    if (id === this.selected) return this.choose(null, true);
    if (!this.group.delete(id)) this.group.add(id);
    this.paint();
  }

  /** Esc toglie la selezione degli altri nodi; il nodo del pannello di dettaglio resta. */
  private key(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !this.group.size || e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return;
    this.group.clear();
    this.paint();
  }

  /** I nodi selezionati, che si spostano insieme: quello del pannello di dettaglio e gli altri. */
  private movingSet(): Set<string> {
    const ids = new Set(this.group);
    if (this.selected) ids.add(this.selected);
    return ids;
  }

  private lassoStart(x: number, y: number): void {
    const el = this.host.ownerDocument.createElement('div');
    el.className = 'vs-lasso';
    this.host.append(el);
    this.lasso = { x, y, el };
    this.lassoMove(x, y);
  }

  private lassoMove(x: number, y: number): void {
    if (!this.lasso) return;
    const r = this.host.getBoundingClientRect();
    const { el } = this.lasso;
    el.style.left = `${Math.min(x, this.lasso.x) - r.left}px`;
    el.style.top = `${Math.min(y, this.lasso.y) - r.top}px`;
    el.style.width = `${Math.abs(x - this.lasso.x)}px`;
    el.style.height = `${Math.abs(y - this.lasso.y)}px`;
  }

  /** I nodi interamente dentro il riquadro si aggiungono alla selezione. */
  private lassoEnd(x: number, y: number): void {
    const lasso = this.lasso;
    this.lasso = undefined;
    if (!lasso) return;
    lasso.el.remove();
    const area = this.paper.clientToLocalRect(
      Math.min(x, lasso.x),
      Math.min(y, lasso.y),
      Math.abs(x - lasso.x),
      Math.abs(y - lasso.y),
    );
    if (!area.width || !area.height) return;
    let added = false;
    for (const e of this.graph.findElementsInArea(area, { strict: true })) {
      const id = String(e.id);
      if (id === this.selected || this.group.has(id)) continue;
      this.group.add(id);
      added = true;
    }
    if (added) this.paint();
  }

  private choose(id: string | null, user = false): void {
    if (id === this.selected) return;
    this.highlight(id);
    this.events.select(this.selected, user);
  }

  /**
   * Seleziona un collegamento per modificarne la forma (Requisito 5): snodi da trascinare, aggiungere con un clic
   * sulla linea e togliere con un doppio clic, estremità da spostare sul bordo dei nodi.
   */
  private chooseLink(key: string | null): void {
    if (key === this.selectedLink) return;
    const previous = this.selectedLink ? this.graph.getCell(this.selectedLink) : undefined;
    if (previous) {
      const v = this.paper.findViewByModel(previous);
      v?.removeTools();
      v?.el.classList.remove('vs-link-selected');
    }
    const link = key ? this.graph.getCell(key) : undefined;
    this.selectedLink = link?.isLink() ? key : null;
    if (link?.isLink()) {
      const v = this.paper.findViewByModel(link) as dia.LinkView;
      // L'estremità spostata si aggancia al lato più vicino, in proporzione: resta lì se il nodo cambia dimensione.
      // Arrotondato come nel file, così ciò che si vede è ciò che si salva.
      const anchor: linkTools.AnchorCallback<anchors.AnchorJSON> = (coords, view) =>
        anchorJsonOf(parseAnchor(formatAnchor(anchorAt(coords, view.model.getBBox())))!);
      v.addTools(
        new dia.ToolsView({
          tools: [
            new linkTools.Vertices({ snapRadius: 8, redundancyRemoval: true }),
            new linkTools.SourceAnchor({ restrictArea: false, snapRadius: 0, anchor }),
            new linkTools.TargetAnchor({ restrictArea: false, snapRadius: 0, anchor }),
          ],
        }),
      );
      v.el.classList.add('vs-link-selected');
    }
    this.events.link(
      link?.isLink() ? { key: String(link.id), route: link.get('vsRoute') as LinkRoute } : null,
    );
  }

  /** Un collegamento modificato dall'utente: si salva poco dopo l'ultima modifica. */
  private touchLink(key: string): void {
    this.dirtyLinks.add(key);
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (this.saveTimer === undefined) this.events.unsaved();
    clearTimeout(this.saveTimer);
    const delay = this.dirtyNodes.size || this.dirtyLinks.size ? SAVE_DELAY : FRAME_SAVE_DELAY;
    this.saveTimer = setTimeout(() => this.flush(), delay);
  }

  /** Se ci sono modifiche raccolte e non ancora inviate. */
  pending(): boolean {
    return this.saveTimer !== undefined;
  }

  /** La forma di un collegamento disegnato, nel formato di ADR-001 D2. */
  private shapeOf(link: dia.Link): LinkShape {
    const shape: LinkShape = { route: (link.get('vsRoute') as LinkRoute) ?? 'straight' };
    const points = link
      .vertices()
      .map((p) => [Math.round(p.x), Math.round(p.y)] as [number, number]);
    if (points.length) shape.points = points;
    const view = this.paper.findViewByModel(link) as dia.LinkView | undefined;
    const end = (which: 'source' | 'target'): string | undefined => {
      const def = which === 'source' ? link.source() : link.target();
      const node = def.id ? this.graph.getCell(def.id) : undefined;
      const point = which === 'source' ? view?.sourceAnchor : view?.targetAnchor;
      if (!def.anchor || !node?.isElement() || !point) return undefined;
      return formatAnchor(anchorAt(point, node.getBBox()));
    };
    const from = end('source');
    const to = end('target');
    if (from) shape.from = from;
    if (to) shape.to = to;
    return shape;
  }

  /**
   * Instrada un collegamento, una volta, e ne fissa il percorso come snodi ortogonali: i disegni successivi non lo
   * ricalcolano (ADR-003 D2). Vale il percorso che si vede durante il trascinamento, con la piega a metà strada tra
   * i due nodi, dove le etichette stanno nello spazio libero; se attraversa un altro nodo, quello di `manhattan`, che
   * lo aggira (ADR-007 D4).
   */
  private reroute(link: dia.Link): void {
    const source = link.source().id;
    const target = link.target().id;
    link.set({ source: { id: source }, target: { id: target }, vertices: [], router: RIGHT_ANGLE });
    const view = this.paper.findViewByModel(link) as dia.LinkView | undefined;
    const points = view ? [view.sourcePoint, ...view.route, view.targetPoint] : [];
    const elements = this.graph.getElements();
    const others = elements
      .filter((e) => e.id !== source && e.id !== target)
      .map((e) => e.getBBox());
    // Il percorso non ripassa nemmeno dentro i suoi due nodi: fuori dal primo e dall'ultimo tratto, che li toccano.
    const ends = elements.filter((e) => e.id === source || e.id === target).map((e) => e.getBBox());
    if (!view || crossesBoxes(points, others) || crossesBoxes(points.slice(1, -1), ends))
      link.set({ router: MANHATTAN });
    const route = view?.route ?? [];
    link.set({
      vertices: route.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
      vsRoute: 'orthogonal',
      router: routerOf('orthogonal'),
    });
  }

  /**
   * Comincia un trascinamento: se il nodo è tra quelli selezionati si spostano tutti, altrimenti solo lui (Requisito
   * 5).
   */
  private dragStart(cell: dia.Cell): void {
    const id = String(cell.id);
    const selection = this.movingSet();
    const members = selection.has(id) ? selection : new Set([id]);
    const others = new Map<string, Point>();
    for (const m of members) {
      const other = m === id ? undefined : this.graph.getCell(m);
      if (other?.isElement()) others.set(m, other.position());
    }
    const origin = cell.isElement() ? cell.position() : { x: 0, y: 0 };
    this.drag = { id, moved: false, members, others, origin, inner: new Map(), outer: [] };
  }

  /**
   * Durante il trascinamento gli altri nodi selezionati seguono il nodo trascinato, e i collegamenti tra due nodi
   * spostati si spostano interi, con i loro snodi. Al primo movimento i collegamenti verso i nodi fermi lasciano il
   * percorso calcolato da ELK e seguono un percorso ad angoli retti economico; `manhattan` si calcola una volta sola,
   * alla fine (ADR-003 D2). I collegamenti diretti restano diretti: seguono il nodo con i loro snodi e ancoraggi
   * (ADR-007 D4).
   */
  private dragMove(): void {
    const drag = this.drag;
    if (!drag) return;
    const cell = this.graph.getCell(drag.id);
    if (!cell?.isElement()) return;
    if (!drag.moved) {
      drag.moved = true;
      this.dragLinks(drag);
    }
    if (!drag.others.size && !drag.inner.size) return;
    const p = cell.position();
    const dx = p.x - drag.origin.x;
    const dy = p.y - drag.origin.y;
    // Un solo aggiornamento della tela per tutti i nodi e i collegamenti spostati.
    this.paper.freeze();
    for (const [id, start] of drag.others)
      this.graph.getCell(id)?.set('position', { x: start.x + dx, y: start.y + dy });
    for (const [key, points] of drag.inner) {
      const link = this.graph.getCell(key);
      if (link?.isLink()) link.vertices(points.map((v) => ({ x: v.x + dx, y: v.y + dy })));
    }
    this.paper.unfreeze();
  }

  /** Divide i collegamenti dei nodi spostati: interni, che si spostano interi, ed esterni, da instradare di nuovo. */
  private dragLinks(drag: Drag): void {
    const seen = new Set<string>();
    for (const id of drag.members) {
      const cell = this.graph.getCell(id);
      if (!cell?.isElement()) continue;
      for (const l of this.graph.getConnectedLinks(cell)) {
        const key = String(l.id);
        if (seen.has(key)) continue;
        seen.add(key);
        if (drag.members.has(String(l.source().id)) && drag.members.has(String(l.target().id))) {
          drag.inner.set(
            key,
            l.vertices().map((v) => ({ x: v.x, y: v.y })),
          );
          continue;
        }
        if (!shapesLayout(l.get('vsKind') as RelationKindName) || l.get('vsRoute') === 'straight')
          continue;
        drag.outer.push(key);
        l.set({
          vertices: [],
          router: RIGHT_ANGLE,
          source: { id: l.source().id },
          target: { id: l.target().id },
        });
      }
    }
  }

  /** Un trascinamento o uno spostamento della vista è finito: i ridisegni in attesa possono partire. */
  private gestureEnded(): void {
    const waiters = this.gestureWaiters;
    this.gestureWaiters = [];
    for (const ok of waiters) ok();
  }

  /**
   * Alla fine del trascinamento i collegamenti verso i nodi fermi si instradano di nuovo, una volta (`reroute`,
   * ADR-007 D4), e nodi e collegamenti si salvano. I collegamenti diretti verso i nodi fermi non cambiano forma:
   * ancoraggi proporzionali e snodi restano; quelli tra due nodi spostati si sono spostati interi.
   */
  private dragEnd(): void {
    const drag = this.drag;
    this.drag = undefined;
    if (!drag?.moved) return;
    for (const id of [drag.id, ...drag.others.keys()]) this.dirtyNodes.add(id);
    for (const [key, points] of drag.inner) {
      const link = this.graph.getCell(key);
      if (!link?.isLink()) continue;
      if (points.length || shapesLayout(link.get('vsKind') as RelationKindName))
        this.dirtyLinks.add(key);
    }
    for (const key of drag.outer) {
      const link = this.graph.getCell(key);
      if (!link?.isLink()) continue;
      this.reroute(link);
      this.dirtyLinks.add(key);
    }
    this.scheduleSave();
  }

  /**
   * La rotella ingrandisce e riduce attorno al puntatore; con Shift sposta la vista, che si sposta anche trascinando
   * lo sfondo. Il pizzico sul trackpad arriva come rotella con Ctrl e ingrandisce anch'esso.
   */
  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const d = wheelPixels(e, this.host.clientHeight);
    if (e.shiftKey) {
      const { tx, ty } = this.paper.translate();
      this.paper.translate(tx - d.x, ty - d.y);
    } else {
      const s = clamp(this.paper.scale().sx * wheelZoom(d.y, e.ctrlKey || e.metaKey));
      this.paper.scaleUniformAtPoint(s, this.paper.clientToLocalPoint(e.clientX, e.clientY));
    }
    this.frameChanged();
  }
}

/** Altezza di una riga per le rotelle che scorrono per righe (`deltaMode` 1, ad esempio Firefox). */
const LINE_HEIGHT = 16;

/** Lo spostamento della rotella in pixel, qualunque sia l'unità con cui il browser lo indica. */
export function wheelPixels(
  e: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode'>,
  pageHeight: number,
): { x: number; y: number } {
  const unit =
    e.deltaMode === 1 // DOM_DELTA_LINE
      ? LINE_HEIGHT
      : e.deltaMode === 2 // DOM_DELTA_PAGE
        ? pageHeight
        : 1;
  return { x: e.deltaX * unit, y: e.deltaY * unit };
}

/**
 * Il fattore di zoom di un evento della rotella. Uno scatto di una rotella vale circa 100 pixel e ingrandisce di
 * circa 1,25, come i pulsanti; gli spostamenti più grandi sono limitati a uno scatto. Il pizzico sul trackpad
 * (`pinch`, Ctrl) manda molti spostamenti piccoli e ha un passo più ampio, perché segua le dita.
 */
export function wheelZoom(dy: number, pinch: boolean): number {
  if (pinch) return Math.exp(-dy * 0.01);
  return Math.exp(-Math.max(-100, Math.min(100, dy)) * 0.0022);
}

/** Shift, ⌘ o Ctrl: il clic aggiunge alla selezione, il trascinamento sullo sfondo traccia un riquadro. */
const adds = (e: dia.Event): boolean => !!(e.shiftKey || e.metaKey || e.ctrlKey);

/** Un trascinamento di nodi in corso (Requisito 5; ADR-007 D4). */
interface Drag {
  /** Il nodo sotto il puntatore, che JointJS sposta. */
  id: string;
  moved: boolean;
  /** I nodi spostati: quello trascinato e, se è selezionato, gli altri selezionati. */
  members: ReadonlySet<string>;
  /** Gli altri nodi spostati, con la posizione di partenza. */
  others: Map<string, Point>;
  /** La posizione di partenza del nodo trascinato. */
  origin: Point;
  /** I collegamenti tra due nodi spostati, con gli snodi di partenza: si spostano interi. */
  inner: Map<string, Point[]>;
  /** I collegamenti ortogonali verso nodi fermi: si instradano di nuovo alla fine. */
  outer: string[];
}

const clamp = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

// ---------- celle

function nodeCell(n: ViewNode, shape: NodeShape, position: Point): dia.Element {
  const markup: dia.MarkupJSON = [{ tagName: 'rect', selector: 'body' }];
  const attrs: Record<string, Record<string, unknown>> = {
    root: { 'data-element-type': n.type, ...(n.external ? { 'data-external': 'true' } : {}) },
    body: {
      width: shape.width,
      height: shape.height,
      rx: 8,
      fill: shape.body.fill,
      stroke: shape.body.stroke,
      strokeWidth: shape.body.strokeWidth,
      strokeDasharray: shape.body.dash ?? 'none',
      cursor: n.external ? 'pointer' : 'move',
    },
  };
  if (n.filteredOut) attrs['root']!['opacity'] = 0.3;
  shape.prims.forEach((p, i) => {
    const sel = `p${i}`;
    if (p.t === 'text') {
      markup.push({ tagName: 'text', selector: sel });
      attrs[sel] = {
        x: p.x,
        y: p.y,
        text: p.text,
        fontSize: p.size,
        fontWeight: p.weight ?? 'normal',
        fontFamily: FONT,
        fill: p.fill,
        textDecoration: p.strike ? 'line-through' : 'none',
        pointerEvents: 'none',
      };
    } else {
      markup.push({ tagName: 'rect', selector: sel }, { tagName: 'text', selector: `${sel}t` });
      attrs[sel] = {
        x: p.x,
        y: p.y,
        width: p.w,
        height: 15,
        rx: 7.5,
        fill: p.fill,
        pointerEvents: 'none',
      };
      attrs[`${sel}t`] = {
        x: p.x + p.w / 2,
        y: p.y + 11,
        text: p.text,
        fontSize: 10,
        fontFamily: FONT,
        fill: '#ffffff',
        textAnchor: 'middle',
        pointerEvents: 'none',
      };
    }
  });
  const json: dia.Element.Attributes = {
    id: n.id,
    type: 'vs.Node',
    position,
    size: { width: shape.width, height: shape.height },
    z: 2,
    markup,
    attrs,
  };
  return new dia.Element(json);
}

function linkCell(
  l: ViewLink,
  shape: LinkShape | undefined,
  text: NotationText,
  colors: NotationColors,
  format: FormatNotation,
): dia.Link {
  const style = linkStyle(l, format, text, colors);
  const source: dia.Link.EndJSON = { id: l.from };
  const target: dia.Link.EndJSON = { id: l.to };
  // La forma salvata o calcolata da ELK: snodi, percorso e ancoraggi proporzionali (ADR-007 D4).
  const from = anchorJson(shape?.from);
  const to = anchorJson(shape?.to);
  if (from) Object.assign(source, { anchor: from, connectionPoint: { name: 'anchor' } });
  if (to) Object.assign(target, { anchor: to, connectionPoint: { name: 'anchor' } });
  const route: LinkRoute = shape?.route ?? (shapesLayout(l.kind) ? 'orthogonal' : 'straight');
  return new shapes.standard.Link({
    id: l.key,
    vsKind: l.kind,
    vsRoute: route,
    source,
    target,
    vertices: (shape?.points ?? []).map(([x, y]) => ({ x, y })),
    router: shape ? routerOf(route) : { name: 'normal' },
    z: 1,
    attrs: {
      root: { 'data-type': l.type },
      line: {
        stroke: style.color,
        strokeWidth: style.width,
        strokeDasharray: style.dash ?? 'none',
        targetMarker: style.arrow
          ? { type: 'path', d: ARROW, fill: style.color, stroke: style.color }
          : { type: 'path', d: '' },
      },
      // Una fascia trasparente più larga della linea: il collegamento si seleziona senza mirare al pixel.
      wrapper: { strokeWidth: 10, cursor: 'pointer' },
    },
    labels: style.label
      ? [
          {
            attrs: {
              text: { text: style.label, fontSize: 10, fontFamily: FONT, fill: colors.label.ink },
              rect: { fill: colors.label.fill, opacity: 0.9 },
            },
          },
        ]
      : [],
  });
}

/**
 * Il router per un percorso. `orthogonal` passa per gli snodi ad angoli retti senza aggirare i nodi (`orthogonalRoute`):
 * costa poco anche durante il trascinamento di uno snodo, e lascia identico un percorso già ortogonale. Il router
 * `orthogonal` di JointJS invece aggira i riquadri dei nodi e aggiunge giri ai percorsi di ELK.
 */
// PROVA: true usa il router `orthogonal` di JointJS al posto del nostro.
const JOINT_ORTHOGONAL = false;

/** Margine tra un nodo riportato in vista e il bordo della tela. */
const VISIBLE_MARGIN = 20;

/**
 * Lo spostamento minimo che porta un intervallo `[start, start + size]` dentro `[0, limit]`, con un margine; zero se
 * è già dentro. Se non ci sta, si mostra l'inizio.
 */
function shift(start: number, size: number, limit: number): number {
  if (start < 0) return -start + VISIBLE_MARGIN;
  const over = start + size - limit;
  if (over > 0) return -Math.min(over + VISIBLE_MARGIN, start);
  return 0;
}

const routerOf = (route: LinkRoute): dia.Link.Attributes['router'] =>
  route === 'orthogonal'
    ? JOINT_ORTHOGONAL
      ? { name: 'orthogonal' }
      : (orthogonalRouter as unknown as dia.Link.Attributes['router'])
    : { name: 'normal' };

function orthogonalRouter(vertices: Point[], _args: unknown, view: dia.LinkView): Point[] {
  const start = view.sourceAnchor;
  const end = view.targetAnchor;
  const source = view.model.getSourceElement();
  const side = source ? anchorAt(start, source.getBBox()).side : 'left';
  return orthogonalRoute(start, vertices, end, side === 'left' || side === 'right');
}

/** L'ancoraggio di JointJS per un ancoraggio del file (`right 0.35`), in percentuale del riquadro del nodo. */
function anchorJson(text: string | undefined): anchors.AnchorJSON | undefined {
  const a = parseAnchor(text);
  return a && anchorJsonOf(a);
}

const anchorJsonOf = (a: Anchor): anchors.AnchorJSON => ({
  name: 'topLeft',
  args: { ...anchorOffset(a), rotate: false },
});

/** Assegna una voce anche se la chiave è un nome come `__proto__`. */
function setEntry<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

const cloneLayout = (l: ViewLayout): ViewLayout => ({
  nodes: { ...l.nodes },
  links: { ...l.links },
});
