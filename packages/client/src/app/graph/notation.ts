import type {
  Accent,
  AttributeDescription,
  FormatDescription,
  RelationTypeDescription,
  StatusDescription,
  Stroke,
  Tone,
  TypeDescription,
  ViewLink,
  ViewNode,
} from '@visualspec/protocol';
import { MESSAGES, type NotationText } from '../i18n';

/**
 * La notazione semplice delle viste grafiche (Requisito 3.1, valutata in `prototypes/notation/`): intestazione in
 * testa, stato e attributi come etichette colorate, tipi di relazione distinti da colore ed etichetta (Requisito 9.2).
 * La forma di un nodo viene dalla struttura (una parte è un nodo più piccolo, un contenitore di parti ne mostra il
 * numero), il colore dall'accento che la descrizione del formato dà al tipo, il colore dello stato dal suo tono
 * (ADR-012 D3): la notazione non conosce nessun formato.
 *
 * Qui si calcola solo la geometria di ogni nodo, come elenco di primitive, a partire da una funzione che misura il
 * testo: il disegno con JointJS è in `diagram.ts`. Così la notazione non dipende dalla libreria (ADR-003 D3) e si
 * prova senza browser. I testi dell'applicazione vengono dal dizionario della lingua scelta (Requisito 18), quelli del
 * formato dalla sua descrizione, che arriva nella stessa lingua.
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

/** I colori di un accento in un tema: fondo e bordo dei nodi, colore dei collegamenti. */
export interface AccentColors {
  fill: string;
  stroke: string;
  line: string;
}

/**
 * I colori della notazione in un tema (Requisito 19). Gli stati e i valori degli attributi sono etichette con il testo
 * bianco e hanno gli stessi colori nei due temi (`TONE_COLOR`, `CHIP_COLOR`); cambiano fondi, bordi, testi e
 * collegamenti.
 */
export interface NotationColors {
  /** Il fondo della tela. */
  background: string;
  ink: string;
  /** Testo e contrassegni dei nodi esterni e degli elementi che non valgono più. */
  gray: string;
  /** Il numero delle parti di un contenitore. */
  secondary: string;
  /** L'intestazione di una parte (`D2`). */
  partChip: string;
  accent: Record<Accent, AccentColors>;
  external: { fill: string; stroke: string };
  retired: { fill: string; stroke: string };
  citation: string;
  containment: string;
  label: { ink: string; fill: string };
}

export const LIGHT_COLORS: NotationColors = {
  background: '#ffffff',
  ink: '#1d2330',
  gray: '#9aa0a6',
  secondary: '#5a6270',
  partChip: '#8a5a2b',
  accent: {
    blue: { fill: '#f4f8fd', stroke: '#4a6fa5', line: '#2b6cb0' },
    violet: { fill: '#f6f4fb', stroke: '#6a5aa5', line: '#6a5aa5' },
    purple: { fill: '#f7f2fa', stroke: '#7b3fa0', line: '#7b3fa0' },
    brown: { fill: '#fdf7f1', stroke: '#a5694a', line: '#a5694a' },
    tan: { fill: '#fffdf9', stroke: '#c49a74', line: '#c49a74' },
    green: { fill: '#f3f9f1', stroke: '#4f8a3c', line: '#2f8f46' },
    teal: { fill: '#eef8f8', stroke: '#0f8b8d', line: '#0f8b8d' },
    orange: { fill: '#fdf4ee', stroke: '#c0602b', line: '#c0602b' },
    olive: { fill: '#f8f5ee', stroke: '#8a6d3b', line: '#8a6d3b' },
    amber: { fill: '#fdf8ec', stroke: '#b7791f', line: '#b7791f' },
    gray: { fill: '#f4f4f5', stroke: '#555b63', line: '#555b63' },
    red: { fill: '#fdf1f0', stroke: '#c0392b', line: '#c0392b' },
    steel: { fill: '#f1f5f8', stroke: '#5d8aa8', line: '#5d8aa8' },
  },
  external: { fill: '#f3f4f5', stroke: '#c4c8cc' },
  retired: { fill: '#f4f4f4', stroke: '#a9aeb4' },
  citation: '#a8adb3',
  containment: '#8a8f96',
  label: { ink: '#3d4450', fill: '#ffffff' },
};

export const DARK_COLORS: NotationColors = {
  background: '#121317',
  ink: '#e4e7eb',
  gray: '#7f858d',
  secondary: '#a3aab5',
  partChip: '#a8703c',
  accent: {
    blue: { fill: '#1a2331', stroke: '#6b9bd8', line: '#5b9be0' },
    violet: { fill: '#211d2e', stroke: '#9a8ad8', line: '#9a8ad8' },
    purple: { fill: '#241b2c', stroke: '#a97ccc', line: '#a97ccc' },
    brown: { fill: '#2a2019', stroke: '#d08a5e', line: '#d08a5e' },
    tan: { fill: '#211b16', stroke: '#b88a62', line: '#b88a62' },
    green: { fill: '#1b2719', stroke: '#6fb35a', line: '#4cb465' },
    teal: { fill: '#162626', stroke: '#2bb3b5', line: '#2bb3b5' },
    orange: { fill: '#2a1d16', stroke: '#e0844f', line: '#e0844f' },
    olive: { fill: '#25211a', stroke: '#b8975a', line: '#b8975a' },
    amber: { fill: '#2a2214', stroke: '#d69e2e', line: '#d69e2e' },
    gray: { fill: '#1e1f22', stroke: '#8b9199', line: '#8b9199' },
    red: { fill: '#2a1716', stroke: '#e06b5e', line: '#e06b5e' },
    steel: { fill: '#18212a', stroke: '#7fa8c4', line: '#7fa8c4' },
  },
  external: { fill: '#1c1e22', stroke: '#4b5058' },
  retired: { fill: '#1b1c1f', stroke: '#5f646b' },
  citation: '#5f656c',
  containment: '#6b7078',
  label: { ink: '#c9cdd3', fill: '#121317' },
};

/** Il colore di ogni tono di stato, uguale nei due temi. */
export const TONE_COLOR: Record<Tone, string> = {
  proposed: '#c99400',
  accepted: '#2f8f46',
  'in-progress': '#2b6cb0',
  done: '#1f7a8c',
  rejected: '#c0392b',
  deprecated: '#7f8790',
  superseded: '#555b63',
};

/** Il colore delle etichette dei valori di attributo, per accento, uguale nei due temi. */
export const CHIP_COLOR: Record<Accent, string> = {
  ...(Object.fromEntries(
    Object.entries(LIGHT_COLORS.accent).map(([a, c]) => [a, c.line]),
  ) as Record<Accent, string>),
  red: '#c0392b',
  orange: '#d68910',
  steel: '#5d8aa8',
};

/** I toni degli elementi che non valgono più: si riconoscono a colpo d'occhio (Requisito 3.1). */
const RETIRED: ReadonlySet<Tone> = new Set(['rejected', 'deprecated', 'superseded']);

/** Larghezza dei nodi: dalla struttura, una parte è più stretta (ADR-012 D3). */
const WIDTH = { part: 240, other: 250 };

/**
 * Ciò che la notazione sa del formato del progetto, dalla sua descrizione: come si chiamano e che aspetto hanno tipi,
 * stati, attributi e relazioni. Senza descrizione (un formato che non si è ancora letto) i nodi non hanno né stato né
 * etichette del formato, e i colori sono quelli dell'accento `gray`.
 */
export interface FormatNotation {
  type(id: string): TypeDescription | undefined;
  status(id: string | undefined): StatusDescription | undefined;
  /** Gli attributi che il formato riconosce, e quelli che il nodo mostra. */
  attributes: readonly AttributeDescription[];
  nodeAttributes: readonly AttributeDescription[];
  /** Il tipo delle parti di un contenitore. */
  partType(container: string): TypeDescription | undefined;
  /** Il tipo contiene elementi autonomi: è un gruppo, come un requisito con i figli o una capability. */
  hasAutonomous(type: string): boolean;
  /** Nome e aspetto di un tipo di relazione tipizzata; per un tipo che il formato non riconosce, il nome scritto. */
  relation(type: string, written?: string): { label: string; accent: Accent; stroke?: Stroke };
}

export function formatNotation(d: FormatDescription | undefined): FormatNotation {
  const types = new Map((d?.types ?? []).map((t) => [t.id, t]));
  const statuses = new Map((d?.statuses ?? []).map((t) => [t.id, t]));
  const relations = new Map<string, RelationTypeDescription>(
    (d?.relationTypes ?? []).map((t) => [t.id, t]),
  );
  return {
    type: (id) => types.get(id),
    status: (id) => (id === undefined ? undefined : statuses.get(id)),
    attributes: d?.attributes ?? [],
    nodeAttributes: (d?.attributes ?? []).filter((a) => a.node),
    partType: (container) => {
      const part = types.get(container)?.contains?.find((c) => c.bond === 'part');
      return part ? types.get(part.type) : undefined;
    },
    hasAutonomous: (type) => !!types.get(type)?.contains?.some((c) => c.bond === 'autonomous'),
    relation: (type, written) => {
      const known = relations.get(type);
      if (known) return known;
      const other = d?.otherRelation ?? { accent: 'gray' as const };
      return { ...other, label: written ?? type };
    },
  };
}

/** Il numero delle parti, con il nome del loro tipo: "3 decisioni". */
export const partsLabel = (n: number, part: TypeDescription | undefined): string =>
  part ? `${n} ${n === 1 ? part.label : part.plural}` : String(n);

/** L'elemento non vale più: il tono del suo stato (Requisito 3.1). */
export const isRetired = (n: ViewNode, format: FormatNotation) => {
  const tone = format.status(n.status)?.tone;
  return !!tone && RETIRED.has(tone);
};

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
  format: FormatNotation,
  text: NotationText = MESSAGES.it.notation,
  colors: NotationColors = LIGHT_COLORS,
): NodeShape {
  const GRAY = colors.gray;
  const width = n.part ? WIDTH.part : WIDTH.other;
  const ext = n.external;
  const retired = isRetired(n, format);
  const ink = ext || retired ? GRAY : colors.ink;
  const prims: Primitive[] = [];
  let y = PAD + 12;

  if (n.part) {
    // Intestazione della parte (`D2`) e titolo, o l'inizio del testo se non ha titolo.
    const label = n.header;
    const w = chipWidth(label, measure);
    prims.push({
      t: 'chip',
      x: PAD,
      y: y - 11,
      w,
      text: label,
      fill: ext ? GRAY : colors.partChip,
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
    const status = format.status(n.status);
    if (!ext && status) {
      const w = chipWidth(status.label, measure);
      prims.push({
        t: 'chip',
        x: width - PAD - w,
        y: y - 11,
        w,
        text: status.label,
        fill: TONE_COLOR[status.tone],
      });
    }
    y += 16;
    const lines = wrap(n.title, width - PAD * 2, 12, measure, ext ? 2 : 3);
    lines.forEach((l, i) =>
      prims.push({ t: 'text', x: PAD, y: y + i * LINE, text: l, size: 12, fill: ink }),
    );
    y += Math.max(0, lines.length - 1) * LINE;
    if (!ext) {
      // Gli attributi che il formato mostra nel nodo (la priorità di un requisito), come etichette.
      for (const a of format.nodeAttributes) {
        const value = a.values.find((v) => v.id === n.values?.[a.id]);
        if (!value) continue;
        y += 8;
        const label = value.short ?? value.label;
        prims.push({
          t: 'chip',
          x: PAD,
          y,
          w: chipWidth(label, measure),
          text: label,
          fill: retired || !value.accent ? GRAY : CHIP_COLOR[value.accent],
        });
        y += CHIP_H;
      }
      // Il numero delle parti e l'avanzamento, se il formato li prevede, su una riga (Requisito 3.1).
      const facts = [
        ...(n.parts !== undefined ? [partsLabel(n.parts, format.partType(n.type))] : []),
        ...(n.progress ? [text.progress(n.progress.done, n.progress.total)] : []),
      ];
      if (facts.length) {
        y += 8;
        prims.push({
          t: 'text',
          x: PAD,
          y: y + 11,
          // Una riga sola, accorciata se non sta nel nodo.
          text: wrap(facts.join(' · '), width - PAD * 2, 11, measure, 1)[0] ?? '',
          size: 11,
          fill: retired ? GRAY : colors.secondary,
        });
        y += CHIP_H;
      }
    }
  }

  const accent = colors.accent[format.type(n.type)?.accent ?? 'gray'];
  const body = ext
    ? { ...colors.external, strokeWidth: 1, dash: '4 3' }
    : retired
      ? { ...colors.retired, strokeWidth: 1.5, dash: '6 3' }
      : { fill: accent.fill, stroke: accent.stroke, strokeWidth: 1.5 };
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

/** Il tratteggio di ogni tratto, uguale nei due temi; le citazioni hanno il loro. */
const DASH: Record<Stroke, string> = {
  dashed: '6 3',
  'dash-dot': '8 3 2 3',
  'short-dashed': '4 2',
};
const CITATION_DASH = '2 3';

/** Quanti caratteri tiene l'intestazione di una parte sull'etichetta di un collegamento. */
const PART_LABEL = 16;

/**
 * L'intestazione di una parte sull'etichetta di un collegamento: un numero come `D3` resta com'è, un titolo lungo (una
 * decisione di design senza numero dell'autore) si accorcia, perché l'etichetta non copra il disegno.
 */
export const shortPart = (header: string): string =>
  header.length > PART_LABEL ? `${header.slice(0, PART_LABEL - 1).trimEnd()}…` : header;

/** Stile ed etichetta di un collegamento (Requisiti 3, 3.2, 4 e 9.2). */
export function linkStyle(
  l: ViewLink,
  format: FormatNotation,
  text: NotationText = MESSAGES.it.notation,
  colors: NotationColors = LIGHT_COLORS,
): LinkStyle {
  if (l.kind === 'containment')
    return { color: colors.containment, width: 1.2, arrow: false, label: '' };
  const parts: string[] = [];
  let color = colors.citation;
  let dash: string | undefined = CITATION_DASH;
  if (l.kind === 'typed') {
    const r = format.relation(l.type, l.label);
    color = colors.accent[r.accent].line;
    dash = r.stroke ? DASH[r.stroke] : undefined;
    parts.push(r.label);
  }
  if (l.parts?.length) parts.push(l.parts.map(shortPart).join(', '));
  if (l.descendants) parts.push(text.children(l.descendants));
  if (l.count > 1 && !l.parts?.length) parts.push(`×${l.count}`);
  return {
    color,
    width: l.kind === 'citation' ? 1 : 1.6,
    ...(dash ? { dash } : {}),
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
