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

// Ogni carattere è largo 6 pixel: le misure sono prevedibili.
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

describe('notazione dei nodi dalla descrizione del formato (Requisito 3.1; ADR-012 D3)', () => {
  it("spezza il testo in righe e accorcia l'ultima", () => {
    expect(wrap('uno due tre quattro', 60, 12, measure, 3)).toEqual(['uno due', 'tre', 'quattro']);
    const two = wrap('uno due tre quattro cinque sei', 60, 12, measure, 2);
    expect(two).toHaveLength(2);
    expect(two[1]).toMatch(/…$/);
    expect(wrap('parolalunghissimasenzaspazi', 60, 12, measure, 2)[0]).toMatch(/^parolalun…$/);
  });

  it("l'intestazione in testa, poi lo stato, gli attributi del nodo e il numero delle parti, con i nomi del formato", () => {
    const t = texts(recipe);
    expect(t[0]).toBe('Pane');
    expect(t).toContain('in bozza');
    expect(t).toContain('si fa in fretta');
    expect(t).toContain('3 passi');
    expect(texts({ ...recipe, parts: 1 })).toContain('1 passo');
    expect(texts({ ...recipe, parts: 0 })).toContain('0 passi');
  });

  it("mostra l'avanzamento accanto al numero delle parti, nella lingua dell'interfaccia (Requisito 3.1)", () => {
    const done = { ...recipe, progress: { done: 1, total: 3 } };
    expect(texts(done)).toContain('3 passi · 1 di 3 fatti');
    // In inglese anche la descrizione del formato, che il guscio chiede nella lingua dell'interfaccia.
    const english = formatNotation({
      ...FAKE_FORMAT,
      types: FAKE_FORMAT.types.map((t) =>
        t.id === 'passo' ? { ...t, label: 'step', plural: 'steps' } : t,
      ),
    });
    const en = nodeShape(done, measure, english, MESSAGES.en.notation).prims;
    expect(en.some((p) => p.t === 'text' && p.text === '3 steps · 1 of 3 done')).toBe(true);
    // Una riga troppo lunga per il nodo si accorcia.
    const long = nodeShape(
      { ...done, progress: { done: 120, total: 135 }, parts: 2400 },
      (t) => t.length * 9,
      format,
    );
    const line = long.prims.find((p) => p.t === 'text' && p.text.includes('passi'));
    expect(line && line.t === 'text' && line.text.endsWith('…')).toBe(true);
  });

  it('stato, attributi e parti hanno i colori del tono e dell’accento', () => {
    const chips = nodeShape(recipe, measure, format).prims.filter((p) => p.t === 'chip');
    expect(chips.map((c) => c.fill)).toEqual([TONE_COLOR.proposed, CHIP_COLOR.steel]);
  });

  it("una parte è un nodo più stretto, con la sua intestazione e l'inizio del testo", () => {
    expect(texts(step)).toEqual(['2', 'Impastare a lungo']);
    expect(nodeShape(step, measure, format).width).toBeLessThan(
      nodeShape(recipe, measure, format).width,
    );
  });

  it('la forma viene dalla struttura, il colore dall’accento del tipo', () => {
    const shape = nodeShape(recipe, measure, format);
    expect(shape.body).toMatchObject({
      fill: LIGHT_COLORS.accent.orange.fill,
      stroke: LIGHT_COLORS.accent.orange.stroke,
    });
    // Due tipi con la stessa struttura hanno la stessa forma: cambia solo il colore.
    const pantry = nodeShape({ ...recipe, type: 'dispensa' }, measure, format);
    expect([pantry.width, pantry.height]).toEqual([shape.width, shape.height]);
    expect(pantry.body.stroke).toBe(LIGHT_COLORS.accent.violet.stroke);
    // Un valore di attributo che il formato non mostra nel nodo, o uno stato sconosciuto, non si mostra.
    expect(texts({ ...recipe, status: 'altro', values: {} })).not.toContain('in bozza');
  });

  it("un nodo esterno è attenuato e senza attributi; un elemento scartato si riconosce a colpo d'occhio", () => {
    const ext = nodeShape({ ...recipe, external: true }, measure, format);
    expect(ext.body.dash).toBeDefined();
    expect(texts({ ...recipe, external: true })).not.toContain('in bozza');
    const rejected = nodeShape({ ...recipe, status: 'scartata' }, measure, format);
    expect(rejected.prims[0]).toMatchObject({ t: 'text', strike: true });
    expect(rejected.body.fill).toBe(LIGHT_COLORS.retired.fill);
  });

  it("l'altezza cresce con le righe del titolo", () => {
    const short = nodeShape({ ...recipe, title: 'Breve' }, measure, format).height;
    const long = {
      ...recipe,
      title: 'Pane casereccio con lievito madre, farina di grano duro e semi',
    };
    expect(nodeShape(long, measure, format).height).toBeGreaterThan(short);
  });

  it('senza descrizione il nodo ha intestazione, titolo e numero delle parti, senza stato né attributi', () => {
    const shape = nodeShape(recipe, measure, formatNotation(undefined));
    expect(shape.prims.map((p) => (p.t === 'text' || p.t === 'chip' ? p.text : ''))).toEqual([
      'Pane',
      'Pane casereccio con lievito madre',
      '3',
    ]);
  });
});

describe('collegamenti (Requisiti 3, 4 e 9.2)', () => {
  const link = (l: Partial<ViewLink>): ViewLink => ({
    key: 'a>usa>b',
    from: 'a',
    to: 'b',
    kind: 'typed',
    type: 'usa',
    count: 1,
    ...l,
  });

  it('un tipo del formato ha il suo nome, colore e tratto; contenimenti e citazioni hanno il loro stile', () => {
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

  it('un tipo che il formato non riconosce ha il nome scritto e l’accento degli altri (ADR-013 D2)', () => {
    const named = linkStyle(link({ type: 'sostituisce', label: 'Sostituisce' }), format);
    expect(named).toMatchObject({ color: LIGHT_COLORS.accent.steel.line, label: 'Sostituisce' });
    expect(named.dash).toBeUndefined();
  });

  it('riporta le parti, i discendenti e il numero delle relazioni unite', () => {
    expect(linkStyle(link({ parts: ['2', '5'], count: 2 }), format).label).toBe('Usa · 2, 5');
    // Un titolo lungo al posto del numero si accorcia.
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

describe('notazione nel tema scuro (Requisito 19)', () => {
  it('nodi e collegamenti prendono i colori del tema; stato e geometria non cambiano', () => {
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
