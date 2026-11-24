import type {
  ElementRole,
  LocalizedText,
  RelationRole,
  Status,
  ViewLink,
  ViewNode,
} from '@visualspec/protocol';
import { MESSAGES, type NotationText } from '../i18n';

/**
 * La notazione semplice delle viste grafiche (Requisito 3.1, valutata in `prototypes/notation/`): intestazione in
 * testa, stato e priorità come etichette colorate, tipi di relazione distinti da colore ed etichetta (Requisito 9.2).
 * Forme e colori dipendono dal ruolo dell'elemento e della relazione, mai dal formato (ADR-012 D2).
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
/**
 * I colori della notazione in un tema (Requisito 19). Stato e priorità sono etichette con il testo bianco e hanno gli
 * stessi colori nei due temi (`STATUS_COLOR`, `PRIORITY_COLOR`); cambiano fondi, bordi, testi e collegamenti.
 */
export interface NotationColors {
  /** Il fondo della tela. */
  background: string;
  ink: string;
  /** Testo e contrassegni dei nodi esterni e degli elementi che non valgono più. */
  gray: string;
  /** Il conteggio delle decisioni di un ADR. */
  secondary: string;
  /** L'intestazione di una decisione (`D2`). */
  decisionChip: string;
  role: Record<ElementRole, { fill: string; stroke: string }>;
  external: { fill: string; stroke: string };
  retired: { fill: string; stroke: string };
  /** Il colore di ogni ruolo di relazione; i contenimenti a parte. */
  relation: Record<Exclude<RelationRole, 'contenimento'>, string>;
  containment: string;
  label: { ink: string; fill: string };
}

export const LIGHT_COLORS: NotationColors = {
  background: '#ffffff',
  ink: '#1d2330',
  gray: '#9aa0a6',
  secondary: '#5a6270',
  decisionChip: '#8a5a2b',
  role: {
    gruppo: { fill: '#f6f4fb', stroke: '#6a5aa5' },
    requisito: { fill: '#f4f8fd', stroke: '#4a6fa5' },
    registro: { fill: '#fdf7f1', stroke: '#a5694a' },
    decisione: { fill: '#fffdf9', stroke: '#c49a74' },
    cambiamento: { fill: '#f3f9f1', stroke: '#4f8a3c' },
  },
  external: { fill: '#f3f4f5', stroke: '#c4c8cc' },
  retired: { fill: '#f4f4f4', stroke: '#a9aeb4' },
  relation: {
    correlato: '#2b6cb0',
    soddisfa: '#2f8f46',
    presuppone: '#7b3fa0',
    realizza: '#0f8b8d',
    'deriva-da': '#c0602b',
    raffina: '#8a6d3b',
    sostituisce: '#555b63',
    'sostituito-da': '#555b63',
    citazione: '#a8adb3',
    modifica: '#b7791f',
  },
  containment: '#8a8f96',
  label: { ink: '#3d4450', fill: '#ffffff' },
};

export const DARK_COLORS: NotationColors = {
  background: '#121317',
  ink: '#e4e7eb',
  gray: '#7f858d',
  secondary: '#a3aab5',
  decisionChip: '#a8703c',
  role: {
    gruppo: { fill: '#211d2e', stroke: '#9a8ad8' },
    requisito: { fill: '#1a2331', stroke: '#6b9bd8' },
    registro: { fill: '#2a2019', stroke: '#d08a5e' },
    decisione: { fill: '#211b16', stroke: '#b88a62' },
    cambiamento: { fill: '#1b2719', stroke: '#6fb35a' },
  },
  external: { fill: '#1c1e22', stroke: '#4b5058' },
  retired: { fill: '#1b1c1f', stroke: '#5f646b' },
  relation: {
    correlato: '#5b9be0',
    soddisfa: '#4cb465',
    presuppone: '#a97ccc',
    realizza: '#2bb3b5',
    'deriva-da': '#e0844f',
    raffina: '#b8975a',
    sostituisce: '#8b9199',
    'sostituito-da': '#8b9199',
    citazione: '#5f656c',
    modifica: '#d69e2e',
  },
  containment: '#6b7078',
  label: { ink: '#c9cdd3', fill: '#121317' },
};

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

const WIDTH: Record<ElementRole, number> = {
  gruppo: 260,
  requisito: 240,
  registro: 260,
  decisione: 240,
  cambiamento: 250,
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
  colors: NotationColors = LIGHT_COLORS,
): NodeShape {
  const GRAY = colors.gray;
  const width = WIDTH[n.role];
  const ext = n.external;
  const retired = isRetired(n);
  const ink = ext || retired ? GRAY : colors.ink;
  const prims: Primitive[] = [];
  let y = PAD + 12;

  if (n.role === 'decisione') {
    // Intestazione della decisione (`D2`) e titolo, o l'inizio del testo se non ha titolo.
    const label = n.header;
    const w = chipWidth(label, measure);
    prims.push({
      t: 'chip',
      x: PAD,
      y: y - 11,
      w,
      text: label,
      fill: ext ? GRAY : colors.decisionChip,
    });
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
      text: n.header,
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
    if (text.formatType) {
      y += 15;
      prims.push({
        t: 'text',
        x: PAD,
        y,
        text: text.formatType(n.formatType),
        size: 10,
        fill: ext || retired ? GRAY : colors.secondary,
      });
    }
    if (!ext) {
      if (n.role === 'requisito' && n.priority) {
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
      } else if (n.role === 'registro' || (n.role === 'cambiamento' && n.decisions)) {
        y += 8;
        const count = n.decisions ?? 0;
        prims.push({
          t: 'text',
          x: PAD,
          y: y + 11,
          text: text.decisions(count),
          size: 11,
          fill: retired ? GRAY : colors.secondary,
        });
        y += CHIP_H;
      }
    }
  }

  const style = colors.role[n.role];
  const body = ext
    ? { ...colors.external, strokeWidth: 1, dash: '4 3' }
    : retired
      ? { ...colors.retired, strokeWidth: 1.5, dash: '6 3' }
      : { ...style, strokeWidth: 1.5 };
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

/** Il tratteggio dei tipi di relazione, uguale nei due temi; i colori sono in `NotationColors.relation`. */
const DASH: Partial<Record<RelationRole, string>> = {
  presuppone: '6 3',
  raffina: '6 3',
  sostituisce: '8 3 2 3',
  'sostituito-da': '8 3 2 3',
  citazione: '2 3',
  modifica: '4 2',
};

/** Stile ed etichetta di un collegamento (Requisiti 3, 3.2, 4 e 9.2). */
export function linkStyle(
  l: ViewLink,
  text: NotationText = MESSAGES.it.notation,
  colors: NotationColors = LIGHT_COLORS,
): LinkStyle {
  if (l.role === 'contenimento')
    return { color: colors.containment, width: 1.2, arrow: false, label: '' };
  const s = { color: colors.relation[l.role], dash: DASH[l.role] };
  const parts: string[] = l.role === 'citazione' ? [] : [relationLabel(l, text)];
  if (l.decisions?.length)
    parts.push(l.decisions.map((d) => d.slice(d.lastIndexOf('/') + 1)).join(', '));
  if (l.descendants) parts.push(text.children(l.descendants));
  if (l.count > 1 && !l.decisions?.length) parts.push(`×${l.count}`);
  return {
    color: s.color,
    width: l.role === 'citazione' ? 1 : 1.6,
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

/**
 * Il nome di una relazione o di un tipo di relazione: quello che il formato dà nelle due lingue (le operazioni delle
 * delta di OpenSpec, ADR-014 D5); quello del dizionario per un nome noto, che ha il tipo uguale al ruolo; altrimenti il
 * nome scritto nel documento (ADR-013 D2).
 */
export function relationLabel(
  r: { type: string; label: string; names?: LocalizedText; role: RelationRole },
  text: NotationText,
): string {
  if (r.names) return r.names[text.lang];
  return r.type === r.role ? text.relation[r.role] : r.label;
}
