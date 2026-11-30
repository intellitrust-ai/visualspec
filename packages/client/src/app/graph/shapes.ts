import type { AnchorSide, LinkShape } from '@visualspec/protocol';
import type { Point } from './layout';

/**
 * Le forme dei collegamenti nel formato di ADR-001 D2, e la loro conversione da e verso punti sui nodi. Funzioni pure,
 * senza JointJS.
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Un ancoraggio: il lato e la posizione lungo il lato, da 0 (sinistra o alto) a 1. */
export interface Anchor {
  side: AnchorSide;
  at: number;
}

const SIDES: readonly AnchorSide[] = ['left', 'right', 'top', 'bottom'];

/** Legge un ancoraggio scritto come `right` o `right 0.35`; `undefined` se non è valido. */
export function parseAnchor(text: string | undefined): Anchor | undefined {
  if (!text) return undefined;
  const [side, at, ...rest] = text.split(' ');
  if (rest.length || !SIDES.includes(side as AnchorSide)) return undefined;
  const n = at === undefined ? 0.5 : Number(at);
  if (!Number.isFinite(n) || n < 0 || n > 1) return undefined;
  return { side: side as AnchorSide, at: n };
}

/** Un ancoraggio nella forma del file: due decimali, e il lato da solo per il centro (ADR-001 D3). */
export function formatAnchor(a: Anchor): string {
  const at = Math.round(a.at * 100) / 100;
  return at === 0.5 ? a.side : `${a.side} ${at}`;
}

/**
 * La posizione di un ancoraggio come percentuali del riquadro del nodo, dall'angolo in alto a sinistra: resta sullo
 * stesso punto del lato se il nodo cambia dimensione.
 */
export function anchorOffset(a: Anchor): { dx: string; dy: string } {
  const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
  switch (a.side) {
    case 'left':
      return { dx: '0%', dy: pct(a.at) };
    case 'right':
      return { dx: '100%', dy: pct(a.at) };
    case 'top':
      return { dx: pct(a.at), dy: '0%' };
    case 'bottom':
      return { dx: pct(a.at), dy: '100%' };
  }
}

/** L'ancoraggio sul lato più vicino a un punto, anche se il punto è dentro il nodo o fuori. */
export function anchorAt(p: Point, box: Box): Anchor {
  const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
  // La distanza dal segmento di ogni lato: vale anche per un punto fuori dal nodo.
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const cx = Math.min(right, Math.max(box.x, p.x));
  const cy = Math.min(bottom, Math.max(box.y, p.y));
  const distances: [AnchorSide, number][] = [
    ['left', Math.hypot(p.x - box.x, p.y - cy)],
    ['right', Math.hypot(p.x - right, p.y - cy)],
    ['top', Math.hypot(p.x - cx, p.y - box.y)],
    ['bottom', Math.hypot(p.x - cx, p.y - bottom)],
  ];
  const [side] = distances.reduce((a, b) => (b[1] < a[1] ? b : a));
  const at =
    side === 'left' || side === 'right'
      ? clamp01(box.height ? (p.y - box.y) / box.height : 0.5)
      : clamp01(box.width ? (p.x - box.x) / box.width : 0.5);
  return { side, at };
}

/**
 * La forma di un collegamento disposto da ELK (ADR-007 D4): percorso ortogonale, snodi e ancoraggi nei punti in cui
 * ELK lo fa partire e arrivare.
 */
export function elkShape(
  route: { start: Point; end: Point; bends: Point[] },
  from: Box,
  to: Box,
): LinkShape {
  return {
    route: 'orthogonal',
    ...(route.bends.length
      ? { points: route.bends.map((p) => [p.x, p.y] as [number, number]) }
      : {}),
    from: formatAnchor(anchorAt(route.start, from)),
    to: formatAnchor(anchorAt(route.end, to)),
  };
}

/** Scarto entro cui due punti si considerano allineati: gli ancoraggi salvati sono arrotondati (ADR-001 D3). */
const ALIGNED = 1.5;

/**
 * Il percorso ortogonale che passa per gli snodi (ADR-001 D2, `orthogonal`): tra due punti non allineati si aggiunge
 * un angolo retto, che alterna la direzione rispetto al tratto precedente. Il primo tratto è orizzontale se il
 * collegamento parte da un lato sinistro o destro. Restituisce i punti intermedi, senza gli estremi; un percorso
 * già ortogonale (come quello di ELK) resta uguale.
 */
export function orthogonalRoute(
  start: Point,
  vertices: readonly Point[],
  end: Point,
  firstHorizontal: boolean,
): Point[] {
  const points = [start, ...vertices, end];
  const out: Point[] = [];
  let horizontal = firstHorizontal;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    if (dx <= ALIGNED && dy <= ALIGNED) {
      // Punti coincidenti: nessun tratto.
    } else if (dx <= ALIGNED) {
      horizontal = true; // il tratto è verticale: il prossimo parte orizzontale
    } else if (dy <= ALIGNED) {
      horizontal = false;
    } else {
      out.push(horizontal ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
      // Il secondo tratto va nell'altra direzione; il prossimo riprende la prima.
    }
    if (i + 1 < points.length - 1) out.push(b);
  }
  return out;
}

/**
 * Il percorso, dato dai suoi punti dall'origine alla destinazione, passa dentro uno dei riquadri allargati di
 * `margin`? Un tratto ortogonale si confronta esattamente; uno obliquo con il riquadro che lo contiene, per eccesso.
 */
export function crossesBoxes(points: readonly Point[], boxes: readonly Box[], margin = 4): boolean {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const left = Math.min(a.x, b.x);
    const right = Math.max(a.x, b.x);
    const top = Math.min(a.y, b.y);
    const bottom = Math.max(a.y, b.y);
    for (const r of boxes) {
      if (
        right > r.x - margin &&
        left < r.x + r.width + margin &&
        bottom > r.y - margin &&
        top < r.y + r.height + margin
      )
        return true;
    }
  }
  return false;
}
