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
 * The graph view drawn with JointJS (ADR-003). It is the library's boundary (ADR-003 D3): the rest of the client
 * passes a `View` and receives the events below, without seeing JointJS's types; the layout changes come out in the
 * format of ADR-001.
 *
 * Performance rule (ADR-005 D3): during a drag no event is fired towards Angular. Events arrive only for actions that
 * change the shell's state: selection, opening another view, and the layout changes, collected and sent shortly after
 * the end of a user action.
 */
export interface DiagramEvents {
  /**
   * A node of the document was selected, or the selection was removed (`null`). `user` says the user did it with a
   * click, not the program (e.g. opening the view on an element).
   */
  select(id: string | null, user?: boolean): void;
  /** An external node was chosen: its document's view opens (Requirement 4). */
  open(node: ViewNode): void;
  /** Layout changes to save (Requirement 5; ADR-007 D2 and D3). */
  layout(change: LayoutChange): void;
  /** The layout mode of the drawn view: fixed (`manual`) or automatic, in its direction. */
  mode(mode: LayoutMode): void;
  /** The link selected to change its shape, or none (Requirement 5). */
  link(selection: LinkSelection | null): void;
  /** There is a layout change waiting to be sent: only once, until it leaves (`layout`). */
  unsaved(): void;
}

/**
 * Layout entries of a view to save: with `replace` the whole view is fixed (ADR-007 D2). The frame alone does not fix
 * it.
 */
export interface LayoutChange {
  view: ViewId;
  replace: boolean;
  nodes: Record<string, NodePosition>;
  links: Record<string, LinkShape>;
  frame?: ViewFrame;
}

/** The layout mode of a view (ADR-007 D2): manual, that is fixed, or automatic in a direction. */
export type LayoutMode = 'manual' | Direction;

export interface LinkSelection {
  key: string;
  route: LinkRoute;
}

/** Zoom and pan of the view, to go back to the same frame. */
export interface Viewport {
  scale: number;
  tx: number;
  ty: number;
}

export interface ShowOptions {
  /** Element to select (Requirements 4 and 10). */
  focus?: string;
  /** Frame to restore, for example going back to the previous view. */
  viewport?: Viewport;
  /**
   * The view's layout changed elsewhere (another tab, the file changed from outside; ADR-008): the one received counts,
   * also when redrawing the same view.
   */
  serverLayout?: boolean;
}

const MIN_SCALE = 0.05;
/** Below this scale the nodes' text can no longer be read: a view opened on an element is centred on it. */
const READABLE_SCALE = 0.5;
/**
 * Below this scale a whole view is not useful even as an overview, because the nodes are barely visible: without an
 * element to show it is fitted to one of its sides (Requirement 4).
 */
const OVERVIEW_SCALE = 0.25;
const MAX_SCALE = 3;
const ARROW = 'M 9 -4.5 0 0 9 4.5 z';
/** Wait after the last change before sending it: close changes go together (ADR-001 D3). */
const SAVE_DELAY = 300;
/**
 * Longer wait for the frame: whoever pans and zooms the view makes many gestures in a row, and each would change the
 * file (ADR-001 D3).
 */
const FRAME_SAVE_DELAY = 1500;
const MANHATTAN = { name: 'manhattan', args: { padding: 12, maxAllowedDirectionChange: 90 } };
/** The right-angle route while dragging: one bend halfway between the two nodes. */
const RIGHT_ANGLE = { name: 'rightAngle', args: { margin: 12 } };

export class Diagram {
  private readonly graph = new dia.Graph({}, { cellNamespace: shapes });
  private readonly paper: dia.Paper;
  private nodes = new Map<string, ViewNode>();
  private selected: string | null = null;
  /**
   * The other selected nodes, with Shift, ⌘ or Ctrl and a click or with the lasso (Requirement 5): they move together
   * with the selected node. They are not part of the place and do not open the detail panel, which stays on `selected`.
   */
  private group = new Set<string>();
  private matched: ReadonlySet<string> = new Set();
  private request = 0;
  private pan: { x: number; y: number; tx: number; ty: number } | undefined;
  private drag: Drag | undefined;
  /** The selection lasso, drawn with Shift on the background: the starting point and its drawing. */
  private lasso: { x: number; y: number; el: HTMLElement } | undefined;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  /** Whoever waits for the end of a drag or of a view pan to redraw (ADR-008 D4). */
  private gestureWaiters: (() => void)[] = [];
  /** The drawn view, and whether it is fixed: then `saved` is its layout as it was saved. */
  private viewId: ViewId | undefined;
  private fixedView = false;
  private saved: ViewLayout | undefined;
  /** The automatic layout direction of the drawn view (ADR-007 D1). */
  private direction: Direction = 'down';
  /** Nodes and links changed by the user and not yet sent. */
  private readonly dirtyNodes = new Set<string>();
  private readonly dirtyLinks = new Set<string>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private selectedLink: string | null = null;
  private readonly onWheel = (e: WheelEvent) => this.wheel(e);
  private readonly resizes: ResizeObserver | undefined;
  private size = { width: 0, height: 0 };
  /** The saved frame of the drawn view (Requirement 5), and whether the current one is still to be sent. */
  private savedFrame: ViewFrame | undefined;
  private dirtyFrame = false;
  /**
   * The view just opened was framed and the user has not touched it yet: if the canvas changes size (the detail panel
   * opening or closing after the drawing) the framing is redone. It holds the element to select, or `null`;
   * `undefined` when there is nothing to redo.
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
      // Nodes are moved; links are changed with the tools of the selected link.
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
      // With Shift a click on the background is an empty lasso: the selection stays.
      if (adds(e)) return;
      this.chooseLink(null);
      const grouped = this.group.size > 0;
      this.group.clear();
      if (this.selected === null) {
        if (grouped) this.paint();
      } else this.choose(null, true);
    });
    this.paper.on('link:pointerclick', (v: dia.LinkView) => this.chooseLink(String(v.model.id)));
    // The link tools change vertices and ends with `ui`: the code's changes have no `ui`.
    this.graph.on(
      'change:vertices change:source change:target',
      (cell: dia.Cell, _value: unknown, opt: { ui?: boolean }) => {
        if (opt.ui && cell.isLink()) this.touchLink(String(cell.id));
      },
    );
    // After a user gesture the frame is theirs: it is no longer redone.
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
   * Draws a view: measures the nodes, computes the automatic layout in the web worker and creates the cells
   * (ADR-007 D1), then takes the view to the requested place (`apply`). Returns `false` if another view was requested
   * in the meantime. If the layout cannot be computed the promise is rejected, the canvas stays empty and `data-ready`
   * is `error`. `text` are the labels in the interface language (Requirement 18), `colors` the theme's colours
   * (Requirement 19), `format` what the format description says about types, statuses and relations (ADR-012 D3).
   */
  async show(
    view: View,
    options: ShowOptions = {},
    text: NotationText = MESSAGES.it.notation,
    colors: NotationColors = LIGHT_COLORS,
    format: FormatNotation = formatNotation(undefined),
  ): Promise<boolean> {
    const request = ++this.request;
    // A refresh does not interrupt a drag: the view is redrawn at its end (ADR-008 D4; ADR-005 D3).
    if (this.drag || this.pan || this.lasso) {
      await new Promise<void>((ok) => this.gestureWaiters.push(ok));
      if (request !== this.request) return false;
    }
    // The changes of the previous view leave before it is replaced.
    this.flush();
    this.host.dataset['ready'] = 'false';
    const shapesById = new Map(
      view.nodes.map((n) => [n.id, nodeShape(n, this.measure, format, text, colors)]),
    );
    const sizes = new Map(
      [...shapesById].map(([id, s]) => [id, { width: s.width, height: s.height }]),
    );
    // Redrawing the same view (other filters, another language, automatic layout restored) the layout state of this
    // drawing counts, which includes the changes just made; a new view brings its saved layout.
    const same = view.id === this.viewId && !options.serverLayout;
    // Redrawing the same view the other nodes of the group stay selected too, if they are still there.
    const group = view.id === this.viewId ? [...this.group] : [];
    const saved = same ? (this.fixedView ? this.saved : undefined) : view.layout;
    const direction = same ? this.direction : directionOf(view, format);
    const frame = same ? this.savedFrame : view.frame;

    const positions = new Map<string, Point>();
    const shapesOf = new Map<string, LinkShape>();
    /** Nodes and links the fixed view did not know: they are placed here and saved at once (ADR-007 D3). */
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
    /** In a fixed view, links without a saved shape are routed once (ADR-007 D3). */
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
   * The view goes back to automatic in the given direction (Requirement 5.1; ADR-007 D2): the saved layout and the
   * changes not yet sent are forgotten. The caller redraws it with `show`, without layout; if the server refuses, it
   * calls the returned function, which puts the saved layout back.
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
    // If the server does not make the view automatic, the saved state comes back: client and server stay in agreement.
    return () => {
      ({
        fixedView: this.fixedView,
        saved: this.saved,
        savedFrame: this.savedFrame,
        direction: this.direction,
      } = before);
    };
  }

  /** The manual layout (ADR-007 D2): an automatic view is fixed as it is drawn, as at the first change. */
  fix(): void {
    if (!this.viewId || this.fixedView || this.host.dataset['ready'] !== 'true') return;
    this.flush(true);
  }

  /**
   * The route of the selected link becomes straight or orthogonal (Requirement 5), with the shape recomputed at once
   * (ADR-007 D4): straight without vertices, orthogonal routed again (`reroute`).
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
   * Sends the collected changes at once (ADR-001 D3). At the first change of an automatic view the view is fixed: all
   * the drawn nodes and links are sent, with the computed shape (ADR-007 D2).
   */
  flush(force = false): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.viewId) return;
    const frame = this.dirtyFrame ? this.currentFrame() : undefined;
    this.dirtyFrame = false;
    if (frame) this.savedFrame = frame;
    if (!force && !this.dirtyNodes.size && !this.dirtyLinks.size) {
      // Only the frame: the view stays as it is, automatic or fixed.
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
   * Takes the already drawn view to another place (for example going back on the same view): the saved frame if there
   * is one, otherwise the element to centre; the selection becomes that element, or none.
   */
  apply(options: ShowOptions): void {
    this.place(options, false);
  }

  private place(options: ShowOptions, drawn: boolean): void {
    const focus = options.focus && this.nodes.has(options.focus) ? options.focus : null;
    this.framing = undefined;
    if (options.viewport) {
      this.setViewport(options.viewport);
      // The remembered frame may be from before the detail panel opened: the node stays visible.
      if (focus) this.reveal(focus);
    } else if (drawn) this.present(focus);
    else if (focus) this.center(focus);
    this.highlight(focus);
    // The shell must know what is selected, even when the selection does not come from a click.
    this.events.select(this.selected);
  }

  /**
   * A view just opened, from the file list or from an external node, is shown as the user left it (Requirement 5); if
   * the selected element stays outside, the view scrolls just enough to show it. If the user never moved it, it is
   * shown whole, and centred on the element only if whole it would not be readable (Requirement 4); without an element,
   * a view so large that whole the nodes would be barely visible is fitted to its width or height, if that is
   * readable, from the top-left corner.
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
   * Fits the view to the side that leaves it largest, width or height, if that is readable, and shows it from the
   * top-left corner; otherwise it leaves it whole.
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

  /** The current frame: the zoom and the diagram point at the top-left corner of the canvas. */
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

  /** The user panned or zoomed the view: the frame is theirs, and it is saved (Requirement 5). */
  private frameChanged(): void {
    this.framing = undefined;
    if (!this.viewId) return;
    this.dirtyFrame = true;
    this.scheduleSave();
  }

  /**
   * Selects a node and highlights those directly linked (Requirement 10), without telling the shell. The other selected
   * nodes stay selected.
   */
  highlight(id: string | null): void {
    this.selected = id && this.graph.getCell(id) ? id : null;
    if (this.selected) this.group.delete(this.selected);
    this.paint();
  }

  /** Draws the selection: the selected node, those linked to it, the other selected nodes. */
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

  /** Highlights the nodes found by search (Requirement 11), also in the views drawn later. */
  mark(ids: ReadonlySet<string>): void {
    this.matched = ids;
    for (const c of this.graph.getElements()) {
      this.paper.findViewByModel(c)?.el.classList.toggle('vs-match', ids.has(String(c.id)));
    }
  }

  /** Selects a node, or none, as with a click: the shell receives the selection. */
  select(id: string | null): void {
    this.choose(id);
  }

  /** Brings a node to the centre of the view. */
  center(id: string, scale?: number): void {
    const cell = this.graph.getCell(id);
    if (!cell?.isElement()) return;
    const s = clamp(scale ?? this.paper.scale().sx);
    const c = cell.getBBox().center();
    this.paper.scale(s, s);
    this.paper.translate(this.host.clientWidth / 2 - c.x * s, this.host.clientHeight / 2 - c.y * s);
  }

  /** Frames the whole view, at the user's request: the frame is saved. */
  fit(): void {
    this.fitContent();
    this.frameChanged();
  }

  /** Frames the whole view, without zooming beyond the actual size. */
  private fitContent(): void {
    if (!this.graph.getElements().length) return;
    this.paper.transformToFitContent({
      // Space stays above for the toolbar, which sits on the view.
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

  /** The selected node, or `null`. */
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

  // ---------- interactions

  /**
   * The canvas changes size, for example when the detail panel opens: the view does not move, so the frame chosen by
   * the user stays (Requirement 10). Only if the selected node ends up outside does the view scroll just enough to
   * show it.
   */
  private resized(): void {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    const before = this.size;
    this.size = { width, height };
    // The first measure, or a hidden canvas: there is nothing to show.
    if (!before.width || !before.height || !width || !height) return;
    if (this.framing !== undefined) return this.present(this.framing);
    if (this.selected) this.reveal(this.selected);
  }

  /** If the node leaves the canvas, the view scrolls just enough to show it. */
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
   * A click on a node. With Shift, ⌘ or Ctrl (`add`) the node enters or leaves the selection, even if external
   * (Requirement 5); without, an external node opens its view and a node of the document becomes the only selected one.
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

  /** Adds a node to the selection or removes it. Removing the selected node closes the detail panel. */
  private toggle(id: string): void {
    if (id === this.selected) return this.choose(null, true);
    if (!this.group.delete(id)) this.group.add(id);
    this.paint();
  }

  /** Esc removes the selection of the other nodes; the detail panel's node stays. */
  private key(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !this.group.size || e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return;
    this.group.clear();
    this.paint();
  }

  /** The selected nodes, which move together: the detail panel's one and the others. */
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

  /** The nodes entirely inside the lasso are added to the selection. */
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
   * Selects a link to change its shape (Requirement 5): vertices to drag, to add with a click on the line and to remove
   * with a double click, ends to move along the nodes' border.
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
      // The moved end snaps to the nearest side, proportionally: it stays there if the node changes size.
      // Rounded as in the file, so what is seen is what is saved.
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

  /** A link changed by the user: it is saved shortly after the last change. */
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

  /** Whether there are collected changes not yet sent. */
  pending(): boolean {
    return this.saveTimer !== undefined;
  }

  /** The shape of a drawn link, in the format of ADR-001 D2. */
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
   * Routes a link, once, and fixes its route as orthogonal vertices: later drawings do not recompute it (ADR-003 D2).
   * The route seen while dragging counts, with the bend halfway between the two nodes, where labels sit in free space;
   * if it crosses another node, `manhattan`'s, which goes around it (ADR-007 D4).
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
    // The route does not even pass back through its own two nodes: outside the first and last segments, which touch them.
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
   * Starts a drag: if the node is among the selected ones they all move, otherwise only it (Requirement 5).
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
   * During the drag the other selected nodes follow the dragged node, and the links between two moved nodes move
   * whole, with their vertices. At the first move the links to the still nodes leave the route computed by ELK and
   * follow a cheap right-angle route; `manhattan` is computed only once, at the end (ADR-003 D2). Straight links stay
   * straight: they follow the node with their vertices and anchors (ADR-007 D4).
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
    // A single canvas update for all the moved nodes and links.
    this.paper.freeze();
    for (const [id, start] of drag.others)
      this.graph.getCell(id)?.set('position', { x: start.x + dx, y: start.y + dy });
    for (const [key, points] of drag.inner) {
      const link = this.graph.getCell(key);
      if (link?.isLink()) link.vertices(points.map((v) => ({ x: v.x + dx, y: v.y + dy })));
    }
    this.paper.unfreeze();
  }

  /** Splits the links of the moved nodes: internal, which move whole, and external, to route again. */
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

  /** A drag or a view pan ended: the pending redraws can start. */
  private gestureEnded(): void {
    const waiters = this.gestureWaiters;
    this.gestureWaiters = [];
    for (const ok of waiters) ok();
  }

  /**
   * At the end of the drag the links to the still nodes are routed again, once (`reroute`, ADR-007 D4), and nodes and
   * links are saved. Straight links to the still nodes do not change shape: proportional anchors and vertices stay;
   * those between two moved nodes moved whole.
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
   * The wheel zooms in and out around the pointer; with Shift it pans the view, which also pans by dragging the
   * background. The trackpad pinch arrives as a wheel with Ctrl and zooms too.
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

/** Height of a line for wheels that scroll by lines (`deltaMode` 1, for example Firefox). */
const LINE_HEIGHT = 16;

/** The wheel movement in pixels, whatever the unit the browser gives it in. */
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
 * The zoom factor of a wheel event. A wheel notch is worth about 100 pixels and zooms by about 1.25, like the buttons;
 * larger movements are limited to one notch. The trackpad pinch (`pinch`, Ctrl) sends many small movements and has a
 * wider step, so that it follows the fingers.
 */
export function wheelZoom(dy: number, pinch: boolean): number {
  if (pinch) return Math.exp(-dy * 0.01);
  return Math.exp(-Math.max(-100, Math.min(100, dy)) * 0.0022);
}

/** Shift, ⌘ or Ctrl: the click adds to the selection, dragging on the background draws a lasso. */
const adds = (e: dia.Event): boolean => !!(e.shiftKey || e.metaKey || e.ctrlKey);

/** A node drag in progress (Requirement 5; ADR-007 D4). */
interface Drag {
  /** The node under the pointer, which JointJS moves. */
  id: string;
  moved: boolean;
  /** The moved nodes: the dragged one and, if it is selected, the other selected ones. */
  members: ReadonlySet<string>;
  /** The other moved nodes, with their starting position. */
  others: Map<string, Point>;
  /** The starting position of the dragged node. */
  origin: Point;
  /** The links between two moved nodes, with their starting vertices: they move whole. */
  inner: Map<string, Point[]>;
  /** The orthogonal links to still nodes: they are routed again at the end. */
  outer: string[];
}

const clamp = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

// ---------- cells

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
  // The shape saved or computed by ELK: vertices, route and proportional anchors (ADR-007 D4).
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
      // A transparent band wider than the line: the link can be selected without aiming at the pixel.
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
 * The router for a route. `orthogonal` passes through the vertices at right angles without going around the nodes
 * (`orthogonalRoute`): it is cheap even while dragging a vertex, and leaves an already orthogonal route identical.
 * JointJS's `orthogonal` router instead goes around the node boxes and adds detours to ELK's routes.
 */
// TRIAL: true uses JointJS's `orthogonal` router instead of ours.
const JOINT_ORTHOGONAL = false;

/** Margin between a node brought back into view and the canvas border. */
const VISIBLE_MARGIN = 20;

/**
 * The smallest shift that brings an interval `[start, start + size]` inside `[0, limit]`, with a margin; zero if it is
 * already inside. If it does not fit, the start is shown.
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

/** The JointJS anchor for an anchor of the file (`right 0.35`), as a percentage of the node box. */
function anchorJson(text: string | undefined): anchors.AnchorJSON | undefined {
  const a = parseAnchor(text);
  return a && anchorJsonOf(a);
}

const anchorJsonOf = (a: Anchor): anchors.AnchorJSON => ({
  name: 'topLeft',
  args: { ...anchorOffset(a), rotate: false },
});

/** Assigns an entry even if the key is a name like `__proto__`. */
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
