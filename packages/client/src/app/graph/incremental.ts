import type { RelationKindName } from '@visualspec/protocol';
import { byId, shapesLayout, type Direction, type Point } from './layout';
import type { Box } from './shapes';

/**
 * Il posizionamento incrementale in una vista fissata (ADR-007 D3): i nodi senza posizione salvata si aggiungono
 * senza spostare gli altri, e senza ELK. Funzione pura e deterministica.
 */

/** Distanza tra nodi vicini e tra un livello e il successivo, come nel layout automatico (`layout.ts`). */
const GAP = 30;
const LAYER = 70;
/** Margine libero intorno a ogni nodo: un nodo nuovo non si avvicina di più. */
const MARGIN = 20;
/** Limite ai tentativi per un nodo: oltre, il nodo resta dove l'ultimo tentativo lo ha portato. */
const MAX_TRIES = 2000;

export interface IncrementalInput {
  direction: Direction;
  /** I nodi già posizionati. */
  placed: ReadonlyMap<string, Box>;
  /** I nodi da posizionare, con la loro dimensione. */
  sizes: ReadonlyMap<string, { width: number; height: number }>;
  /** I collegamenti della vista; le citazioni non contano. */
  links: readonly { from: string; to: string; kind: RelationKindName }[];
}

/** Le posizioni dei nodi nuovi, trattati in ordine di identificatore (ADR-007 D3). */
export function placeNew(input: IncrementalInput): Map<string, Point> {
  const { direction } = input;
  /** Dall'alto in basso e dal basso verso l'alto i livelli si susseguono lungo `y`. */
  const down = direction !== 'right';
  const boxes = new Map(input.placed);
  const links = input.links.filter((l) => shapesLayout(l.kind) && l.from !== l.to);
  const out = new Map<string, Point>();
  // La fascia dei nodi senza collegamenti: sotto l'area occupata prima di aggiungere i nodi nuovi, da sinistra a destra.
  const area = bounds([...input.placed.values()]);
  const band: Point = area ? { x: area.x, y: area.y + area.height + LAYER } : { x: 0, y: 0 };

  for (const id of [...input.sizes.keys()].sort(byId)) {
    const { width, height } = input.sizes.get(id)!;
    let start: Point;
    /** La ricerca dello spazio libero procede lungo l'asse trasversale alla direzione della vista, o lungo la fascia. */
    let alongX = down;
    const parentLink = links.find(
      (l) => l.kind === 'containment' && l.to === id && boxes.has(l.from),
    );
    const placedBox = (n: string) => boxes.get(n);
    /** I nodi già posizionati a cui il nodo punta, e quelli che puntano a lui. */
    const targets = links
      .filter((l) => l.from === id)
      .map((l) => placedBox(l.to))
      .filter((b): b is Box => !!b);
    const sources = links
      .filter((l) => l.to === id)
      .map((l) => placedBox(l.from))
      .filter((b): b is Box => !!b);
    const neighbours = [...targets, ...sources];
    if (parentLink) {
      // Un figlio va dopo il padre (sotto, anche dal basso verso l'alto), accanto agli altri figli già posizionati.
      const parent = boxes.get(parentLink.from)!;
      const siblings = links
        .filter((l) => l.kind === 'containment' && l.from === parentLink.from && l.to !== id)
        .map((l) => boxes.get(l.to))
        .filter((b): b is Box => !!b);
      start = down
        ? {
            x: siblings.length ? Math.max(...siblings.map((b) => b.x + b.width)) + GAP : parent.x,
            y: parent.y + parent.height + LAYER,
          }
        : {
            x: parent.x + parent.width + LAYER,
            y: siblings.length ? Math.max(...siblings.map((b) => b.y + b.height)) + GAP : parent.y,
          };
    } else if (neighbours.length) {
      // Vicino ai nodi collegati, dopo di loro nella direzione della vista.
      const cx = average(neighbours.map((b) => b.x + b.width / 2));
      const cy = average(neighbours.map((b) => b.y + b.height / 2));
      if (direction === 'up') {
        // Le frecce salgono: sotto i nodi a cui punta, altrimenti sopra quelli che puntano a lui.
        start = targets.length
          ? { x: cx - width / 2, y: Math.max(...targets.map((b) => b.y + b.height)) + LAYER }
          : { x: cx - width / 2, y: Math.min(...sources.map((b) => b.y)) - LAYER - height };
      } else {
        start = down
          ? { x: cx - width / 2, y: Math.max(...neighbours.map((b) => b.y + b.height)) + LAYER }
          : { x: Math.max(...neighbours.map((b) => b.x + b.width)) + LAYER, y: cy - height / 2 };
      }
    } else {
      // Senza collegamenti: nella fascia sotto l'area occupata dalla vista.
      start = band;
      alongX = true;
    }
    const at = freeSpot(
      { x: Math.round(start.x), y: Math.round(start.y), width, height },
      boxes,
      alongX,
    );
    boxes.set(id, at);
    out.set(id, { x: at.x, y: at.y });
  }
  return out;
}

/**
 * Il primo spazio libero a partire da `box`: finché il nodo si sovrappone a un altro (con il margine), lo si sposta
 * oltre quel nodo lungo l'asse trasversale (`x` per le viste dall'alto in basso). Il salto oltre il nodo che ingombra
 * garantisce che la ricerca avanzi sempre.
 */
function freeSpot(box: Box, boxes: ReadonlyMap<string, Box>, down: boolean): Box {
  const b = { ...box };
  for (let i = 0; i < MAX_TRIES; i++) {
    const hit = [...boxes.values()].find((o) => overlaps(b, o));
    if (!hit) return b;
    if (down) b.x = hit.x + hit.width + MARGIN;
    else b.y = hit.y + hit.height + MARGIN;
  }
  return b;
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + MARGIN &&
  b.x < a.x + a.width + MARGIN &&
  a.y < b.y + b.height + MARGIN &&
  b.y < a.y + a.height + MARGIN;

const average = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

function bounds(boxes: Box[]): Box | undefined {
  if (!boxes.length) return undefined;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x, y, width: right - x, height: bottom - y };
}
