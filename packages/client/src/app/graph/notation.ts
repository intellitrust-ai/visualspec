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
 * The simple notation of the graph views (Requirement 3.1): header first, status and attributes as coloured labels,
 * relation types told apart by colour and label (Requirement 9.2). The shape of a node comes from the structure (a part
 * is a smaller node, a container of parts shows their number), the colour from the accent the format description gives
 * the type, the status colour from its tone (ADR-012 D3): the notation knows no format.
 *
 * Only the geometry of every node is computed here, as a list of primitives, from a function that measures the text:
 * the drawing with JointJS is in `diagram.ts`. So the notation does not depend on the library (ADR-003 D3) and is
 * tested without a browser. The application's texts come from the dictionary of the chosen language (Requirement 18),
 * the format's from its description, which arrives in the same language.
 */

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Width in pixels of a text, with the font `FONT`. */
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

/** The colours of an accent in a theme: nodes' background and border, links' colour. */
export interface AccentColors {
  fill: string;
  stroke: string;
  line: string;
}

/**
 * The notation colours in a theme (Requirement 19). Statuses and attribute values are labels with white text and have
 * the same colours in both themes (`TONE_COLOR`, `CHIP_COLOR`); backgrounds, borders, texts and links change.
 */
export interface NotationColors {
  /** The canvas background. */
  background: string;
  ink: string;
  /** Text and marks of external nodes and of elements that no longer count. */
  gray: string;
  /** The number of parts of a container. */
  secondary: string;
  /** The header of a part (`D2`). */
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

/** The colour of every status tone, the same in both themes. */
export const TONE_COLOR: Record<Tone, string> = {
  proposed: '#c99400',
  accepted: '#2f8f46',
  'in-progress': '#2b6cb0',
  done: '#1f7a8c',
  rejected: '#c0392b',
  deprecated: '#7f8790',
  superseded: '#555b63',
};

/** The colour of the attribute value labels, by accent, the same in both themes. */
export const CHIP_COLOR: Record<Accent, string> = {
  ...(Object.fromEntries(
    Object.entries(LIGHT_COLORS.accent).map(([a, c]) => [a, c.line]),
  ) as Record<Accent, string>),
  red: '#c0392b',
  orange: '#d68910',
  steel: '#5d8aa8',
};

/** The tones of elements that no longer count: they are recognised at a glance (Requirement 3.1). */
const RETIRED: ReadonlySet<Tone> = new Set(['rejected', 'deprecated', 'superseded']);

/** Node width: from the structure, a part is narrower (ADR-012 D3). */
const WIDTH = { part: 240, other: 250 };

/**
 * What the notation knows about the project's format, from its description: what types, statuses, attributes and
 * relations are called and look like. Without a description (a format not read yet) nodes have neither status nor
 * format labels, and the colours are those of the `gray` accent.
 */
export interface FormatNotation {
  type(id: string): TypeDescription | undefined;
  status(id: string | undefined): StatusDescription | undefined;
  /** The attributes the format recognises, and those the node shows. */
  attributes: readonly AttributeDescription[];
  nodeAttributes: readonly AttributeDescription[];
  /** The type of the parts of a container. */
  partType(container: string): TypeDescription | undefined;
  /** The type contains autonomous elements: it is a group, like a requirement with children or a capability. */
  hasAutonomous(type: string): boolean;
  /** Name and look of a typed relation type; for a type the format does not recognise, the written name. */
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

/** The number of parts, with the name of their type: "3 decisions". */
export const partsLabel = (n: number, part: TypeDescription | undefined): string =>
  part ? `${n} ${n === 1 ? part.label : part.plural}` : String(n);

/** The element no longer counts: the tone of its status (Requirement 3.1). */
export const isRetired = (n: ViewNode, format: FormatNotation) => {
  const tone = format.status(n.status)?.tone;
  return !!tone && RETIRED.has(tone);
};

/** Breaks a text into lines at most `width` wide, with at most `maxLines` lines (the last ends with "…"). */
export function wrap(
  text: string,
  width: number,
  size: number,
  measure: Measure,
  maxLines: number,
  weight: 'normal' | 'bold' = 'normal',
): string[] {
  const m: Measure = (t, s) => measure(t, s, weight);
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (!current || m(next, size) <= width) current = next;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    const words = lines[maxLines - 1]!.split(' ');
    while (words.length > 1 && m(`${words.join(' ')} …`, size) > width) words.pop();
    lines[maxLines - 1] = `${words.join(' ')} …`;
  }
  // A word longer than the line stays whole: it is shortened so as not to leave the node.
  return lines.map((l) => (m(l, size) > width ? shorten(l, width, size, m) : l));
}

function shorten(text: string, width: number, size: number, measure: Measure): string {
  let s = text;
  while (s.length > 1 && measure(`${s}…`, size) > width) s = s.slice(0, -1);
  return `${s}…`;
}

const chipWidth = (text: string, measure: Measure) => Math.ceil(measure(text, 10)) + 14;

/** The geometry of a node (Requirement 3.1). */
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

  const inner = width - PAD * 2;
  if (n.part && chipWidth(n.header, measure) > inner / 3) {
    // A long header (a design decision without a number, whose header is its title) is a text, not a chip: in bold,
    // on more lines, with the title below if it has one.
    const header = wrap(n.header, inner, 12, measure, 3, 'bold');
    header.forEach((l, i) =>
      prims.push({
        t: 'text',
        x: PAD,
        y: y + i * LINE,
        text: l,
        size: 12,
        weight: 'bold',
        fill: ink,
      }),
    );
    y += Math.max(0, header.length - 1) * LINE;
    if (n.title) {
      y += 16;
      const lines = wrap(n.title, inner, 12, measure, 3);
      lines.forEach((l, i) =>
        prims.push({ t: 'text', x: PAD, y: y + i * LINE, text: l, size: 12, fill: ink }),
      );
      y += Math.max(0, lines.length - 1) * LINE;
    }
  } else if (n.part) {
    // Header of the part (`D2`) and title, or the start of the text if it has no title.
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
    // The header beside the status chip: a long one (an OpenSpec requirement's name) goes on more lines.
    const status = ext ? undefined : format.status(n.status);
    const chip = status ? chipWidth(status.label, measure) : 0;
    const header = wrap(n.header, width - PAD * 2 - (chip ? chip + 6 : 0), 12, measure, 3, 'bold');
    header.forEach((l, i) =>
      prims.push({
        t: 'text',
        x: PAD,
        y: y + i * LINE,
        text: l,
        size: 12,
        weight: 'bold',
        fill: ink,
        strike: retired,
      }),
    );
    if (status) {
      prims.push({
        t: 'chip',
        x: width - PAD - chip,
        y: y - 11,
        w: chip,
        text: status.label,
        fill: TONE_COLOR[status.tone],
      });
    }
    y += Math.max(0, header.length - 1) * LINE + 16;
    const lines = wrap(n.title, width - PAD * 2, 12, measure, ext ? 2 : 3);
    lines.forEach((l, i) =>
      prims.push({ t: 'text', x: PAD, y: y + i * LINE, text: l, size: 12, fill: ink }),
    );
    y += Math.max(0, lines.length - 1) * LINE;
    if (!ext) {
      // The attributes the format shows in the node (a requirement's priority), as labels.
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
      // The number of parts and the progress, if the format has them, on one line (Requirement 3.1).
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
          // A single line, shortened if it does not fit in the node.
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

// ---------- links

export interface LinkStyle {
  color: string;
  width: number;
  dash?: string;
  /** Arrow at the target; containments have none. */
  arrow: boolean;
  /** Label text; empty if the link has none. */
  label: string;
}

/** The dash pattern of every stroke, the same in both themes; citations have their own. */
const DASH: Record<Stroke, string> = {
  dashed: '6 3',
  'dash-dot': '8 3 2 3',
  'short-dashed': '4 2',
};
const CITATION_DASH = '2 3';

/** How many characters a part's header keeps on a link label. */
const PART_LABEL = 16;

/**
 * A part's header on a link label: a number like `D3` stays as it is, a long title (a design decision without the
 * author's number) is shortened, so that the label does not cover the drawing.
 */
export const shortPart = (header: string): string =>
  header.length > PART_LABEL ? `${header.slice(0, PART_LABEL - 1).trimEnd()}…` : header;

/** Style and label of a link (Requirements 3, 3.2, 4 and 9.2). */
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

/** Measures the text with a canvas: it is the same font that draws the SVG. */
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
