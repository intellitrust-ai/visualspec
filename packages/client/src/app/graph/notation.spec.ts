import type { ViewLink, ViewNode } from '@visualspec/protocol';
import { FAKE_FORMAT } from '../../testing/fake-format';
import { MESSAGES } from '../i18n';
import {
  CHIP_COLOR,
  DARK_COLORS,
  LIGHT_COLORS,
  TONE_COLOR,
  formatNotation,
  linkStyle,
  nodeShape,
  wrap,
  type Measure,
} from './notation';

// Every character is 6 pixels wide: the measures are predictable.
const measure: Measure = (text) => text.length * 6;
const format = formatNotation(FAKE_FORMAT);
const texts = (n: ViewNode) =>
  nodeShape(n, measure, format).prims.flatMap((p) =>
    p.t === 'text' || p.t === 'chip' ? [p.text] : [],
  );

const recipe: ViewNode = {
  id: 'r:pane',
  type: 'ricetta',
  header: 'Pane',
  title: 'Pane casereccio con lievito madre',
  status: 'bozza',
  values: { difficolta: 'facile' },
  parts: 3,
  external: false,
  view: 'r:pane',
};
const step: ViewNode = {
  id: 'r:pane/2',
  type: 'passo',
  part: true,
  header: '2',
  title: '',
  summary: 'Impastare a lungo',
  external: false,
  view: 'r:pane',
};

describe('node notation from the format description (Requirement 3.1; ADR-012 D3)', () => {
  it('breaks the text into lines and shortens the last', () => {
    expect(wrap('uno due tre quattro', 60, 12, measure, 3)).toEqual(['uno due', 'tre', 'quattro']);
    const two = wrap('uno due tre quattro cinque sei', 60, 12, measure, 2);
    expect(two).toHaveLength(2);
    expect(two[1]).toMatch(/…$/);
    expect(wrap('parolalunghissimasenzaspazi', 60, 12, measure, 2)[0]).toMatch(/^parolalun…$/);
  });

  it('the header first, then the status, the node attributes and the number of parts, with the format names', () => {
    const t = texts(recipe);
    expect(t[0]).toBe('Pane');
    expect(t).toContain('in bozza');
    expect(t).toContain('si fa in fretta');
    expect(t).toContain('3 passi');
    expect(texts({ ...recipe, parts: 1 })).toContain('1 passo');
    expect(texts({ ...recipe, parts: 0 })).toContain('0 passi');
  });

  it('shows the progress beside the number of parts, in the interface language (Requirement 3.1)', () => {
    const done = { ...recipe, progress: { done: 1, total: 3 } };
    expect(texts(done)).toContain('3 passi · 1 di 3 fatti');
    // In English the format description too, which the shell asks in the interface language.
    const english = formatNotation({
      ...FAKE_FORMAT,
      types: FAKE_FORMAT.types.map((t) =>
        t.id === 'passo' ? { ...t, label: 'step', plural: 'steps' } : t,
      ),
    });
    const en = nodeShape(done, measure, english, MESSAGES.en.notation).prims;
    expect(en.some((p) => p.t === 'text' && p.text === '3 steps · 1 of 3 done')).toBe(true);
    // A line too long for the node is shortened.
    const long = nodeShape(
      { ...done, progress: { done: 120, total: 135 }, parts: 2400 },
      (t) => t.length * 9,
      format,
    );
    const line = long.prims.find((p) => p.t === 'text' && p.text.includes('passi'));
    expect(line && line.t === 'text' && line.text.endsWith('…')).toBe(true);
  });

  it('status, attributes and parts have the colours of the tone and the accent', () => {
    const chips = nodeShape(recipe, measure, format).prims.filter((p) => p.t === 'chip');
    expect(chips.map((c) => c.fill)).toEqual([TONE_COLOR.proposed, CHIP_COLOR.steel]);
  });

  it('a long part header is a text on more lines, not a chip that leaves the node', () => {
    const title = 'Pannello «elenco» al posto del pannello vuoto, con le righe dal modello';
    const shape = nodeShape({ ...step, header: title, summary: 'Testo' }, measure, format);
    expect(shape.prims.some((p) => p.t === 'chip')).toBe(false);
    const lines = shape.prims.filter((p) => p.t === 'text');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map((l) => (l.t === 'text' ? l.text : '')).join(' ')).toBe(title);
    for (const l of lines) {
      if (l.t === 'text') expect(l.x + measure(l.text, 12)).toBeLessThanOrEqual(shape.width);
    }
  });

  it('a part is a narrower node, with its header and the start of the text', () => {
    expect(texts(step)).toEqual(['2', 'Impastare a lungo']);
    expect(nodeShape(step, measure, format).width).toBeLessThan(
      nodeShape(recipe, measure, format).width,
    );
  });

  it('the shape comes from the structure, the colour from the type accent', () => {
    const shape = nodeShape(recipe, measure, format);
    expect(shape.body).toMatchObject({
      fill: LIGHT_COLORS.accent.orange.fill,
      stroke: LIGHT_COLORS.accent.orange.stroke,
    });
    // Two types with the same structure have the same shape: only the colour changes.
    const pantry = nodeShape({ ...recipe, type: 'dispensa' }, measure, format);
    expect([pantry.width, pantry.height]).toEqual([shape.width, shape.height]);
    expect(pantry.body.stroke).toBe(LIGHT_COLORS.accent.violet.stroke);
    // An attribute value the format does not show in the node, or an unknown status, is not shown.
    expect(texts({ ...recipe, status: 'altro', values: {} })).not.toContain('in bozza');
  });

  it('an external node is dimmed and without attributes; a discarded element is recognised at a glance', () => {
    const ext = nodeShape({ ...recipe, external: true }, measure, format);
    expect(ext.body.dash).toBeDefined();
    expect(texts({ ...recipe, external: true })).not.toContain('in bozza');
    const rejected = nodeShape({ ...recipe, status: 'scartata' }, measure, format);
    expect(rejected.prims[0]).toMatchObject({ t: 'text', strike: true });
    expect(rejected.body.fill).toBe(LIGHT_COLORS.retired.fill);
  });

  it('a long header goes on more lines beside the status, without reaching it', () => {
    const name = 'Modalità locale raggiungibile solo dalla UI dell applicazione';
    const shape = nodeShape({ ...recipe, header: name, title: '' }, measure, format);
    const chip = shape.prims.find((p) => p.t === 'chip')!;
    const lines = shape.prims.filter((p) => p.t === 'text' && p.weight === 'bold');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map((l) => (l.t === 'text' ? l.text : '')).join(' ')).toBe(name);
    for (const l of lines)
      if (l.t === 'text') expect(l.x + measure(l.text, 12)).toBeLessThan(chip.x);
    expect(shape.height).toBeGreaterThan(
      nodeShape({ ...recipe, title: '' }, measure, format).height,
    );
  });

  it('the height grows with the title lines', () => {
    const short = nodeShape({ ...recipe, title: 'Breve' }, measure, format).height;
    const long = {
      ...recipe,
      title: 'Pane casereccio con lievito madre, farina di grano duro e semi',
    };
    expect(nodeShape(long, measure, format).height).toBeGreaterThan(short);
  });

  it('without a description the node has header, title and number of parts, without status or attributes', () => {
    const shape = nodeShape(recipe, measure, formatNotation(undefined));
    expect(shape.prims.map((p) => (p.t === 'text' || p.t === 'chip' ? p.text : ''))).toEqual([
      'Pane',
      'Pane casereccio con lievito madre',
      '3',
    ]);
  });
});

describe('links (Requirements 3, 4 and 9.2)', () => {
  const link = (l: Partial<ViewLink>): ViewLink => ({
    key: 'a>usa>b',
    from: 'a',
    to: 'b',
    kind: 'typed',
    type: 'usa',
    count: 1,
    ...l,
  });

  it('a format type has its name, colour and stroke; containments and citations have their own style', () => {
    expect(linkStyle(link({}), format)).toMatchObject({
      label: 'Usa',
      color: LIGHT_COLORS.accent.green.line,
      dash: '6 3',
      arrow: true,
    });
    expect(linkStyle(link({ kind: 'containment', type: 'containment' }), format)).toMatchObject({
      arrow: false,
      label: '',
    });
    expect(linkStyle(link({ kind: 'citation', type: 'citation' }), format)).toMatchObject({
      label: '',
      color: LIGHT_COLORS.citation,
    });
  });

  it("a type the format does not recognise has the written name and the others' accent (ADR-013 D2)", () => {
    const named = linkStyle(link({ type: 'sostituisce', label: 'Sostituisce' }), format);
    expect(named).toMatchObject({ color: LIGHT_COLORS.accent.steel.line, label: 'Sostituisce' });
    expect(named.dash).toBeUndefined();
  });

  it('shows the parts, the descendants and the number of merged relations', () => {
    expect(linkStyle(link({ parts: ['2', '5'], count: 2 }), format).label).toBe('Usa · 2, 5');
    // A long title in place of the number is shortened.
    expect(
      linkStyle(link({ parts: ['Use Redis for session storage', 'D2'], count: 2 }), format).label,
    ).toBe('Usa · Use Redis for s…, D2');
    expect(linkStyle(link({ descendants: 4 }), format).label).toBe('Usa · + 4 figli');
    expect(linkStyle(link({ count: 3 }), format).label).toBe('Usa · ×3');
    expect(linkStyle(link({ descendants: 2 }), format, MESSAGES.en.notation).label).toBe(
      'Usa · + 2 children',
    );
  });
});

describe('notation in the dark theme (Requirement 19)', () => {
  it('nodes and links take the theme colours; status and geometry do not change', () => {
    const light = nodeShape(recipe, measure, format, undefined, LIGHT_COLORS);
    const dark = nodeShape(recipe, measure, format, undefined, DARK_COLORS);
    expect(dark.body.fill).toBe(DARK_COLORS.accent.orange.fill);
    expect(dark.body.fill).not.toBe(light.body.fill);
    expect(dark.prims[0]).toMatchObject({ t: 'text', fill: DARK_COLORS.ink });
    expect(dark.prims.find((p) => p.t === 'chip')?.fill).toBe(
      light.prims.find((p) => p.t === 'chip')?.fill,
    );
    expect([dark.width, dark.height]).toEqual([light.width, light.height]);
    const l: ViewLink = { key: 'k', from: 'a', to: 'b', kind: 'typed', type: 'usa', count: 1 };
    expect(linkStyle(l, format, MESSAGES.it.notation, DARK_COLORS).color).toBe(
      DARK_COLORS.accent.green.line,
    );
  });
});
