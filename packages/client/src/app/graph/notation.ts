import type { Status, ViewLink, ViewNode } from '@visualspec/protocol';
import { MESSAGES, type NotationText } from '../i18n';

/**
 * La notazione semplice delle viste grafiche (Requisito 3.1, valutata in `prototypes/notation/`): identificatore in
 * testa, stato e priorità come etichette colorate, tipi di relazione distinti da colore ed etichetta (Requisito 9.2).
 *
 * Qui si calcola solo la geometria di ogni nodo, come elenco di primitive, a partire da una funzione che misura il
 * testo: il disegno con JointJS è in `diagram.ts`. Così la notazione non dipende dalla libreria (ADR-003 D3) e si
 * prova senza browser. I testi delle etichette vengono dal dizionario della lingua scelta (Requisito 18).
 */

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Larghezza in pixel di un testo, con il carattere `FONT`. */
export type Measure = (text: string, size: number, weight?: 'normal' | 'bold') => number;

export type Primitive =
  | {
      t: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      weight?: 'normal' | 'bold';
      fill: string;
      strike?: boolean;
    }
  | { t: 'chip'; x: number; y: number; w: number; text: string; fill: string };

export interface NodeShape {
  width: number;
  height: number;
  body: { fill: string; stroke: string; strokeWidth: number; dash?: string };
  prims: Primitive[];
}

const PAD = 10;
const LINE = 15;
const CHIP_H = 15;
const GRAY = '#9aa0a6';
const INK = '#1d2330';

export const STATUS_COLOR: Record<Status, string> = {
  proposto: '#c99400',
  accettato: '#2f8f46',
  'in corso': '#2b6cb0',
  implementato: '#1f7a8c',
  rifiutato: '#c0392b',
  deprecato: '#7f8790',
  superato: '#555b63',
};

const PRIORITY_COLOR: Record<string, string> = {
  alta: '#c0392b',
  media: '#d68910',
  bassa: '#5d8aa8',
};

const KIND_STYLE: Record<ViewNode['kind'], { fill: string; stroke: string }> = {
  requirement: { fill: '#f4f8fd', stroke: '#4a6fa5' },
  adr: { fill: '#fdf7f1', stroke: '#a5694a' },
  decision: { fill: '#fffdf9', stroke: '#c49a74' },
  plan: { fill: '#f3f9f1', stroke: '#4f8a3c' },
};

const WIDTH: Record<ViewNode['kind'], number> = {
  requirement: 240,
  adr: 260,
  decision: 240,
  plan: 250,
};

/** Elementi che non valgono più: si riconoscono a colpo d'occhio (Requisito 3.1). */
export const isRetired = (n: ViewNode) =>
  n.superseded === true ||
  n.status === 'rifiutato' ||
  n.status === 'deprecato' ||
  n.status === 'superato';

/** Spezza un testo in righe larghe al più `width`, con al più `maxLines` righe (l'ultima termina con "…"). */
export function wrap(
  text: string,
  width: number,
  size: number,
  measure: Measure,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (!current || measure(next, size) <= width) current = next;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    const words = lines[maxLines - 1]!.split(' ');
    while (words.length > 1 && measure(`${words.join(' ')} …`, size) > width) words.pop();
    lines[maxLines - 1] = `${words.join(' ')} …`;
  }
  // Una parola più lunga della riga resta intera: la si accorcia per non uscire dal nodo.
  return lines.map((l) => (measure(l, size) > width ? shorten(l, width, size, measure) : l));
}

function shorten(text: string, width: number, size: number, measure: Measure): string {
  let s = text;
  while (s.length > 1 && measure(`${s}…`, size) > width) s = s.slice(0, -1);
  return `${s}…`;
}

const chipWidth = (text: string, measure: Measure) => Math.ceil(measure(text, 10)) + 14;

/** La geometria di un nodo (Requisito 3.1). */
export function nodeShape(
  n: ViewNode,
  measure: Measure,
  text: NotationText = MESSAGES.it.notation,
): NodeShape {
  const width = WIDTH[n.kind];
  const ext = n.external;
  const retired = isRetired(n);
  const ink = ext || retired ? GRAY : INK;
  const prims: Primitive[] = [];
  let y = PAD + 12;

  if (n.kind === 'decision') {
    // Identificatore della decisione (`D2`) e titolo, o l'inizio del testo se non ha titolo.
    const label = n.id.slice(n.id.lastIndexOf('/') + 1);
    const w = chipWidth(label, measure);
    prims.push({ t: 'chip', x: PAD, y: y - 11, w, text: label, fill: ext ? GRAY : '#8a5a2b' });
    const body = n.title || n.summary || '';
    const lines = wrap(body, width - PAD * 2 - w - 6, 12, measure, 3);
    lines.forEach((l, i) =>
      prims.push({ t: 'text', x: PAD + w + 6, y: y + i * LINE, text: l, size: 12, fill: ink }),
    );
    y += Math.max(0, lines.length - 1) * LINE;
  } else {
    prims.push({
      t: 'text',
      x: PAD,
      y,
      text: n.id,
      size: 12,
      weight: 'bold',
      fill: ink,
      strike: retired,
    });
    if (!ext) {
      const status = n.superseded && n.status !== 'superato' ? 'superato' : n.status;
      if (status) {
        const label = text.status[status];
        const w = chipWidth(label, measure);
        prims.push({
          t: 'chip',
          x: width - PAD - w,
          y: y - 11,
          w,
          text: label,
          fill: STATUS_COLOR[status],
        });
      }
    }
    y += 16;
    const lines = wrap(n.title, width - PAD * 2, 12, measure, ext ? 2 : 3);
    lines.forEach((l, i) =>
      prims.push({ t: 'text', x: PAD, y: y + i * LINE, text: l, size: 12, fill: ink }),
    );
    y += Math.max(0, lines.length - 1) * LINE;
    if (!ext) {
      if (n.kind === 'requirement' && n.priority) {
        y += 8;
        const label = text.priority(n.priority);
        prims.push({
          t: 'chip',
          x: PAD,
          y,
          w: chipWidth(label, measure),
          text: label,
          fill: retired ? GRAY : (PRIORITY_COLOR[n.priority] ?? GRAY),
        });
        y += CHIP_H;
      } else if (n.kind === 'adr') {
        y += 8;
        const count = n.decisions ?? 0;
        prims.push({
          t: 'text',
          x: PAD,
          y: y + 11,
          text: text.decisions(count),
          size: 11,
          fill: retired ? GRAY : '#5a6270',
        });
        y += CHIP_H;
      }
    }
  }

  const style = KIND_STYLE[n.kind];
  const body = ext
    ? { fill: '#f3f4f5', stroke: '#c4c8cc', strokeWidth: 1, dash: '4 3' }
    : retired
      ? { fill: '#f4f4f4', stroke: '#a9aeb4', strokeWidth: 1.5, dash: '6 3' }
      : { fill: style.fill, stroke: style.stroke, strokeWidth: 1.5 };
  return { width, height: Math.ceil(y + PAD), body, prims };
}

// ---------- collegamenti

export interface LinkStyle {
  color: string;
  width: number;
  dash?: string;
  /** Freccia alla destinazione; i contenimenti non ne hanno. */
  arrow: boolean;
  /** Testo dell'etichetta; vuoto se il collegamento non ne ha. */
  label: string;
}

const TYPE_STYLE: Record<string, { color: string; dash?: string }> = {
  correlato: { color: '#2b6cb0' },
  soddisfa: { color: '#2f8f46' },
  presuppone: { color: '#7b3fa0', dash: '6 3' },
  realizza: { color: '#0f8b8d' },
  'deriva-da': { color: '#c0602b' },
  raffina: { color: '#8a6d3b', dash: '6 3' },
  sostituisce: { color: '#555b63', dash: '8 3 2 3' },
  'sostituito-da': { color: '#555b63', dash: '8 3 2 3' },
  citazione: { color: '#a8adb3', dash: '2 3' },
};
const OTHER = { color: '#6b7280', dash: '4 2' };

/** Stile ed etichetta di un collegamento (Requisiti 3, 3.2, 4 e 9.2). */
export function linkStyle(l: ViewLink, text: NotationText = MESSAGES.it.notation): LinkStyle {
  if (l.type === 'contenimento') return { color: '#8a8f96', width: 1.2, arrow: false, label: '' };
  const s = TYPE_STYLE[l.type] ?? OTHER;
  const parts: string[] = l.type === 'citazione' ? [] : [text.relation[l.type] ?? l.label];
  if (l.decisions?.length)
    parts.push(l.decisions.map((d) => d.slice(d.lastIndexOf('/') + 1)).join(', '));
  if (l.descendants) parts.push(text.children(l.descendants));
  if (l.count > 1 && !l.decisions?.length) parts.push(`×${l.count}`);
  return {
    color: s.color,
    width: l.type === 'citazione' ? 1 : 1.6,
    ...(s.dash ? { dash: s.dash } : {}),
    arrow: true,
    label: parts.join(' · '),
  };
}

/** Misura il testo con un canvas: è lo stesso carattere che disegna l'SVG. */
export function canvasMeasure(): Measure {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return (text, size) => text.length * size * 0.55;
  const cache = new Map<string, number>();
  return (text, size, weight = 'normal') => {
    const key = `${weight}|${size}|${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      ctx.font = `${weight} ${size}px ${FONT}`;
      w = ctx.measureText(text).width;
      cache.set(key, w);
    }
    return w;
  };
}
