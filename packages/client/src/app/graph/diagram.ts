import { dia, shapes } from '@joint/core';
import type { View, ViewLink, ViewNode } from '@visualspec/protocol';
import { elkGraph, readLayout, shapesLayout, type Layout, type Point } from './layout';
import { MESSAGES, type NotationText } from '../i18n';
import type { LayoutEngine } from './layout-engine';
import { FONT, linkStyle, nodeShape, type Measure, type NodeShape } from './notation';

/**
 * La vista grafica disegnata con JointJS (ADR-003). È il confine della libreria (ADR-003 D3): il resto del client
 * passa una `View` e riceve gli eventi qui sotto, senza vedere i tipi di JointJS.
 *
 * Regola per le prestazioni (ADR-005 D3): durante un trascinamento non si chiama nessun evento verso Angular. Gli
 * eventi arrivano solo per azioni che cambiano lo stato del guscio: selezione e apertura di un'altra vista.
 */
export interface DiagramEvents {
  /** Un nodo del documento è stato selezionato, oppure la selezione è stata tolta (`null`). */
  select(id: string | null): void;
  /** È stato scelto un nodo esterno: si apre la vista del suo documento (Requisito 4). */
  open(node: ViewNode): void;
}

/** Zoom e spostamento della vista, per tornare alla stessa inquadratura. */
export interface Viewport {
  scale: number;
  tx: number;
  ty: number;
}

export interface ShowOptions {
  /** Elemento da selezionare e centrare (Requisiti 4 e 10). */
  focus?: string;
  /** Inquadratura da ripristinare, ad esempio tornando alla vista precedente. */
  viewport?: Viewport;
}

const MIN_SCALE = 0.05;
const MAX_SCALE = 3;
const ARROW = 'M 9 -4.5 0 0 9 4.5 z';

export class Diagram {
  private readonly graph = new dia.Graph({}, { cellNamespace: shapes });
  private readonly paper: dia.Paper;
  private nodes = new Map<string, ViewNode>();
  private selected: string | null = null;
  private matched: ReadonlySet<string> = new Set();
  private request = 0;
  private pan: { x: number; y: number; tx: number; ty: number } | undefined;
  private drag: { id: string; moved: boolean } | undefined;
  private readonly onWheel = (e: WheelEvent) => this.wheel(e);
  private readonly resizes: ResizeObserver | undefined;
  private size = { width: 0, height: 0 };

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
      background: { color: '#ffffff' },
      // Si spostano solo i nodi; la modifica delle frecce arriva con il layout salvato (PLAN-1, tappa 6).
      interactive: (view: dia.CellView) => (view.model.isElement() ? { elementMove: true } : false),
      defaultConnectionPoint: { name: 'boundary', args: { stroke: false } },
      defaultConnector: { name: 'rounded', args: { radius: 6 } },
      clickThreshold: 3,
    });
    this.paper.on('element:pointerclick', (v: dia.ElementView) => this.click(String(v.model.id)));
    this.paper.on('blank:pointerclick', () => this.choose(null));
    this.paper.on('element:pointerdown', (v: dia.ElementView) => {
      this.drag = { id: String(v.model.id), moved: false };
    });
    this.paper.on('element:pointermove', () => this.dragMove());
    this.paper.on('element:pointerup', () => this.dragEnd());
    this.paper.on('blank:pointerdown', (e: dia.Event) => {
      const { tx, ty } = this.paper.translate();
      this.pan = { x: e.clientX ?? 0, y: e.clientY ?? 0, tx, ty };
    });
    this.paper.on('blank:pointermove', (e: dia.Event) => {
      if (this.pan) {
        this.paper.translate(
          this.pan.tx + (e.clientX ?? 0) - this.pan.x,
          this.pan.ty + (e.clientY ?? 0) - this.pan.y,
        );
      }
    });
    this.paper.on('blank:pointerup', () => (this.pan = undefined));
    host.addEventListener('wheel', this.onWheel, { passive: false });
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
   * `text` sono le etichette nella lingua dell'interfaccia (Requisito 18).
   */
  async show(
    view: View,
    options: ShowOptions = {},
    text: NotationText = MESSAGES.it.notation,
  ): Promise<boolean> {
    const request = ++this.request;
    this.host.dataset['ready'] = 'false';
    const shapesById = new Map(view.nodes.map((n) => [n.id, nodeShape(n, this.measure, text)]));
    const sizes = new Map(
      [...shapesById].map(([id, s]) => [id, { width: s.width, height: s.height }]),
    );
    let result;
    try {
      result = await this.engine.layout(elkGraph(view, sizes));
    } catch (e) {
      if (request !== this.request) return false;
      this.nodes = new Map();
      this.selected = null;
      this.graph.resetCells([]);
      this.host.dataset['view'] = view.id;
      this.host.dataset['ready'] = 'error';
      this.events.select(null);
      throw e;
    }
    if (request !== this.request) return false;
    const layout = readLayout(result, view);

    this.nodes = new Map(view.nodes.map((n) => [n.id, n]));
    this.selected = null;
    const cells: dia.Cell[] = view.nodes.map((n) =>
      nodeCell(n, shapesById.get(n.id)!, layout.nodes.get(n.id) ?? { x: 0, y: 0 }),
    );
    for (const l of view.links) {
      if (this.nodes.has(l.from) && this.nodes.has(l.to) && l.from !== l.to)
        cells.push(linkCell(l, layout, text));
    }
    this.paper.freeze();
    this.graph.resetCells(cells);
    this.paper.unfreeze();
    this.mark(this.matched);

    this.place(options, true);
    this.host.dataset['view'] = view.id;
    this.host.dataset['ready'] = 'true';
    return true;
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
    if (options.viewport) this.setViewport(options.viewport);
    else if (focus) this.center(focus, drawn ? 1 : undefined);
    else if (drawn) this.fit();
    this.highlight(focus);
    // Il guscio deve sapere che cosa è selezionato, anche quando la selezione non viene da un clic.
    this.events.select(this.selected);
  }

  /** Seleziona un nodo ed evidenzia quelli collegati direttamente (Requisito 10), senza avvisare il guscio. */
  highlight(id: string | null): void {
    this.selected = id && this.graph.getCell(id) ? id : null;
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
      const on = c.isLink() ? links.has(id) : related.has(id);
      el.classList.toggle('vs-selected', id === this.selected);
      el.classList.toggle('vs-related', !!cell && on && id !== this.selected);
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

  /** Inquadra tutta la vista, senza ingrandire oltre la dimensione reale. */
  fit(): void {
    if (!this.graph.getElements().length) return;
    this.paper.transformToFitContent({
      padding: 30,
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
    this.request++;
    this.host.removeEventListener('wheel', this.onWheel);
    this.resizes?.disconnect();
    this.paper.remove();
  }

  // ---------- interazioni

  /**
   * La tela cambia dimensione, ad esempio quando si apre il pannello di dettaglio: la vista resta centrata sullo
   * stesso punto, e il nodo selezionato resta visibile.
   */
  private resized(): void {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    const before = this.size;
    this.size = { width, height };
    // La prima misura, o una tela nascosta: non c'è un centro da mantenere.
    if (!before.width || !before.height || !width || !height) return;
    const { tx, ty } = this.paper.translate();
    this.paper.translate(tx + (width - before.width) / 2, ty + (height - before.height) / 2);
    const cell = this.selected ? this.graph.getCell(this.selected) : undefined;
    if (!cell?.isElement()) return;
    const box = this.paper.localToPaperRect(cell.getBBox());
    if (box.x < 0 || box.y < 0 || box.x + box.width > width || box.y + box.height > height) {
      this.center(String(cell.id));
    }
  }

  private click(id: string): void {
    const node = this.nodes.get(id);
    if (!node) return;
    if (node.external) this.events.open(node);
    else this.choose(id);
  }

  private choose(id: string | null): void {
    if (id === this.selected) return;
    this.highlight(id);
    this.events.select(this.selected);
  }

  /**
   * Al primo movimento di un trascinamento i collegamenti del nodo lasciano il percorso calcolato da ELK e seguono
   * un percorso ad angoli retti economico; `manhattan` si calcola una volta sola, alla fine (ADR-003 D2).
   */
  private dragMove(): void {
    if (!this.drag || this.drag.moved) return;
    this.drag.moved = true;
    const cell = this.graph.getCell(this.drag.id);
    if (!cell?.isElement()) return;
    for (const l of this.graph.getConnectedLinks(cell)) {
      if (!shapesLayout(String(l.get('vsType')))) continue;
      l.set({
        vertices: [],
        router: { name: 'rightAngle', args: { margin: 12 } },
        source: { id: l.source().id },
        target: { id: l.target().id },
      });
    }
  }

  private dragEnd(): void {
    const drag = this.drag;
    this.drag = undefined;
    if (!drag?.moved) return;
    const cell = this.graph.getCell(drag.id);
    if (!cell?.isElement()) return;
    for (const l of this.graph.getConnectedLinks(cell)) {
      if (!shapesLayout(String(l.get('vsType')))) continue;
      l.router({ name: 'manhattan', args: { padding: 12, maxAllowedDirectionChange: 90 } });
      // Il percorso trovato diventa una serie di snodi: i trascinamenti successivi non lo ricalcolano.
      const route = (this.paper.findViewByModel(l) as dia.LinkView | undefined)?.route ?? [];
      l.set({
        vertices: route.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
        router: { name: 'normal' },
      });
    }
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
      return;
    }
    const s = clamp(this.paper.scale().sx * wheelZoom(d.y, e.ctrlKey || e.metaKey));
    this.paper.scaleUniformAtPoint(s, this.paper.clientToLocalPoint(e.clientX, e.clientY));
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

const clamp = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

// ---------- celle

function nodeCell(n: ViewNode, shape: NodeShape, position: Point): dia.Element {
  const markup: dia.MarkupJSON = [{ tagName: 'rect', selector: 'body' }];
  const attrs: Record<string, Record<string, unknown>> = {
    root: { 'data-kind': n.kind, ...(n.external ? { 'data-external': 'true' } : {}) },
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

function linkCell(l: ViewLink, layout: Layout, text: NotationText): dia.Link {
  const style = linkStyle(l, text);
  const route = layout.links.get(l.key);
  const source: dia.Link.EndJSON = { id: l.from };
  const target: dia.Link.EndJSON = { id: l.to };
  const vertices: Point[] = [];
  // Il percorso ortogonale di ELK, con i punti di partenza e di arrivo come ancoraggi (ADR-007 D4).
  const from = layout.nodes.get(l.from);
  const to = layout.nodes.get(l.to);
  if (route && from && to) {
    source.anchor = {
      name: 'topLeft',
      args: { dx: route.start.x - from.x, dy: route.start.y - from.y },
    };
    source.connectionPoint = { name: 'anchor' };
    target.anchor = { name: 'topLeft', args: { dx: route.end.x - to.x, dy: route.end.y - to.y } };
    target.connectionPoint = { name: 'anchor' };
    vertices.push(...route.bends);
  }
  return new shapes.standard.Link({
    id: l.key,
    vsType: l.type,
    source,
    target,
    vertices,
    router: { name: 'normal' },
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
    },
    labels: style.label
      ? [
          {
            attrs: {
              text: { text: style.label, fontSize: 10, fontFamily: FONT, fill: '#3d4450' },
              rect: { fill: '#ffffff', opacity: 0.9 },
            },
          },
        ]
      : [],
  });
}
