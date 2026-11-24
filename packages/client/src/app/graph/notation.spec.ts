import type { ViewLink, ViewNode } from '@visualspec/protocol';
import { MESSAGES } from '../i18n';
import { DARK_COLORS, LIGHT_COLORS, linkStyle, nodeShape, wrap, type Measure } from './notation';

// Ogni carattere è largo 6 pixel: le misure sono prevedibili.
const measure: Measure = (text) => text.length * 6;
const texts = (n: ViewNode) =>
  nodeShape(n, measure).prims.flatMap((p) => (p.t === 'text' || p.t === 'chip' ? [p.text] : []));

const REQ_TYPE = { id: 'requisito', label: { it: 'Requisito', en: 'Requirement' } };
const ADR = {
  role: 'registro',
  formatType: { id: 'adr', label: { it: 'ADR', en: 'ADR' } },
} as const;

const req: ViewNode = {
  id: 'Req-3.1',
  role: 'requisito',
  formatType: REQ_TYPE,
  header: 'Req-3.1',
  title: 'I nodi mostrano identificatore, titolo e attributi principali',
  status: 'proposto',
  priority: 'alta',
  external: false,
  view: 'requirements',
};

describe('notazione dei nodi (Requisito 3.1)', () => {
  it("spezza il testo in righe e accorcia l'ultima", () => {
    expect(wrap('uno due tre quattro', 60, 12, measure, 3)).toEqual(['uno due', 'tre', 'quattro']);
    const two = wrap('uno due tre quattro cinque sei', 60, 12, measure, 2);
    expect(two).toHaveLength(2);
    expect(two[1]).toMatch(/…$/);
    expect(wrap('parolalunghissimasenzaspazi', 60, 12, measure, 2)[0]).toMatch(/^parolalun…$/);
  });

  it('un requisito mostra identificatore in testa, titolo, stato e priorità', () => {
    const t = texts(req);
    expect(t[0]).toBe('Req-3.1');
    expect(t).toContain('proposto');
    expect(t).toContain('priorità alta');
    expect(t.join(' ')).toContain('I nodi mostrano');
  });

  it("un ADR mostra stato e numero di decisioni; una decisione il suo Dn e l'inizio del testo", () => {
    const adr = texts({
      ...req,
      id: 'ADR-004',
      ...ADR,
      header: 'ADR-004',
      status: 'accettato',
      decisions: 6,
      view: 'ADR-004',
    });
    expect(adr).toContain('accettato');
    expect(adr).toContain('6 decisioni');
    const d = texts({
      id: 'ADR-004/D2',
      role: 'decisione',
      formatType: { id: 'decisione', label: { it: 'Decisione', en: 'Decision' } },
      header: 'D2',
      title: '',
      summary: 'Archyne è incorporato',
      external: false,
      view: 'ADR-004',
    });
    expect(d).toEqual(['D2', 'Archyne è incorporato']);
  });

  it('una change mostra il numero delle sue decisioni, se ne ha; un piano no', () => {
    const change = {
      ...req,
      id: 'change:add-2fa',
      role: 'cambiamento' as const,
      formatType: { id: 'change', label: { it: 'Change', en: 'Change' } },
      header: 'add-2fa',
      title: 'Add two-factor authentication',
      priority: undefined,
      view: 'change:add-2fa',
    };
    expect(texts({ ...change, decisions: 2 })).toContain('2 decisioni');
    expect(texts(change).some((t) => t.includes('decision'))).toBe(false);
  });

  it('mostra il tipo del formato solo se la notazione lo chiede: un progetto con più formati (ADR-012 D2)', () => {
    const plain = nodeShape(req, measure);
    const text = { ...MESSAGES.en.notation, formatType: (f: ViewNode['formatType']) => f.label.en };
    const typed = nodeShape(req, measure, text);
    const label = (s: typeof plain) => s.prims.filter((p) => p.t === 'text').map((p) => p.text);
    expect(label(plain)).not.toContain('Requirement');
    expect(label(typed)).toContain('Requirement');
    expect(typed.height).toBeGreaterThan(plain.height);
  });

  it('un nodo esterno è attenuato e senza attributi', () => {
    const s = nodeShape({ ...req, external: true }, measure);
    expect(s.body.dash).toBeDefined();
    expect(texts({ ...req, external: true })).not.toContain('proposto');
  });

  it("i requisiti rifiutati e gli ADR superati si riconoscono a colpo d'occhio", () => {
    const s = nodeShape({ ...req, status: 'rifiutato' }, measure);
    expect(s.prims[0]).toMatchObject({ t: 'text', strike: true });
    const adr = texts({
      ...req,
      id: 'ADR-001',
      ...ADR,
      header: 'ADR-001',
      status: 'accettato',
      superseded: true,
    });
    expect(adr).toContain('superato');
  });

  it("l'altezza cresce con le righe del titolo", () => {
    const short = nodeShape({ ...req, title: 'Breve' }, measure).height;
    expect(nodeShape(req, measure).height).toBeGreaterThan(short);
  });
});

describe('notazione per ruolo (ADR-012 D2)', () => {
  it("l'intestazione è in testa al posto dell'identificatore", () => {
    expect(texts({ ...req, id: 'cap:auth#login', header: 'Login' })[0]).toBe('Login');
  });

  it('forma e colori vengono dal ruolo, non dal tipo del formato né dal tipo di elemento', () => {
    const other = { id: 'capability', label: { it: 'Capability', en: 'Capability' } };
    const group = nodeShape({ ...req, role: 'gruppo', formatType: other }, measure);
    expect(group.body).toMatchObject(LIGHT_COLORS.role.gruppo);
    expect(nodeShape({ ...req, formatType: other }, measure)).toEqual(nodeShape(req, measure));
    // Il numero di decisioni è del ruolo registro, la priorità del ruolo requisito.
    expect(texts({ ...req, role: 'registro', decisions: 2 })).toContain('2 decisioni');
    expect(texts({ ...req, role: 'registro', decisions: 2 })).not.toContain('priorità alta');
  });
});

describe('collegamenti (Requisiti 3, 4 e 9.2)', () => {
  const link = (l: Partial<ViewLink>): ViewLink => ({
    key: 'a>correlato>b',
    from: 'a',
    to: 'b',
    type: 'correlato',
    label: 'Correlato',
    role: 'correlato',
    count: 1,
    ...l,
  });

  it('ogni tipo ha colore ed etichetta; i contenimenti non hanno freccia né etichetta', () => {
    expect(linkStyle(link({})).label).toBe('Correlato');
    expect(
      linkStyle(link({ type: 'soddisfa', label: 'Soddisfa', role: 'soddisfa' })).color,
    ).not.toBe(linkStyle(link({})).color);
    expect(
      linkStyle(link({ type: 'contenimento', label: 'contenimento', role: 'contenimento' })),
    ).toMatchObject({ arrow: false, label: '' });
    expect(
      linkStyle(link({ type: 'citazione', label: 'citazione', role: 'citazione' })).label,
    ).toBe('');
  });

  it('un nome non riconosciuto ha lo stile di Correlato e mantiene il suo nome (ADR-013 D2)', () => {
    const named = linkStyle(link({ type: 'implementa', label: 'Implementa' }));
    expect(named).toMatchObject({ color: linkStyle(link({})).color, label: 'Implementa' });
    expect(named.dash).toBeUndefined();
  });

  it('il nome che il formato dà nelle due lingue vale su quello scritto (ADR-014 D5)', () => {
    const adds = link({
      type: 'aggiunge',
      label: 'aggiunge',
      role: 'modifica',
      names: { it: 'Aggiunge', en: 'Adds' },
    });
    expect(linkStyle(adds).label).toBe('Aggiunge');
    expect(linkStyle(adds, MESSAGES.en.notation).label).toBe('Adds');
    expect(linkStyle(adds).color).toBe(
      linkStyle(link({ type: 'modifica', role: 'modifica' })).color,
    );
  });

  it('riporta decisioni, discendenti e numero delle relazioni unite', () => {
    expect(linkStyle(link({ decisions: ['ADR-004/D2', 'ADR-004/D5'], count: 2 })).label).toBe(
      'Correlato · D2, D5',
    );
    expect(linkStyle(link({ descendants: 4 })).label).toBe('Correlato · + 4 figli');
    expect(linkStyle(link({ count: 3 })).label).toBe('Correlato · ×3');
  });
});

describe('etichette in inglese (Requisito 18)', () => {
  const en = MESSAGES.en.notation;
  it('stati, priorità, decisioni, tipi di relazione noti e figli', () => {
    const t = nodeShape(req, measure, en).prims.flatMap((p) =>
      p.t === 'text' || p.t === 'chip' ? [p.text] : [],
    );
    expect(t).toContain('proposed');
    expect(t).toContain('high priority');
    const adr: ViewNode = {
      ...req,
      id: 'ADR-004',
      ...ADR,
      header: 'ADR-004',
      decisions: 1,
      view: 'ADR-004',
    };
    expect(
      nodeShape(adr, measure, en).prims.some((p) => p.t === 'text' && p.text === '1 decision'),
    ).toBe(true);
    const link: ViewLink = {
      key: 'a>deriva-da>b',
      from: 'a',
      to: 'b',
      type: 'deriva-da',
      label: 'Deriva da',
      role: 'deriva-da',
      count: 1,
      descendants: 2,
    };
    expect(linkStyle(link, en).label).toBe('Derives from · + 2 children');
    const named = { ...link, type: 'verifica', label: 'Verifica', role: 'correlato' } as const;
    expect(linkStyle(named, en).label).toBe('Verifica · + 2 children');
  });
});

describe('notazione nel tema scuro (Requisito 19)', () => {
  const link: ViewLink = {
    key: 'a',
    from: 'Req-1',
    to: 'ADR-001',
    type: 'soddisfa',
    label: 'Soddisfa',
    role: 'soddisfa',
    count: 1,
  };

  it('nodi e collegamenti prendono i colori del tema; stato e geometria non cambiano', () => {
    const light = nodeShape(req, measure, MESSAGES.it.notation, LIGHT_COLORS);
    const dark = nodeShape(req, measure, MESSAGES.it.notation, DARK_COLORS);
    expect(dark.body.fill).toBe(DARK_COLORS.role.requisito.fill);
    expect(dark.body.fill).not.toBe(light.body.fill);
    expect(dark.prims[0]).toMatchObject({ t: 'text', fill: DARK_COLORS.ink });
    expect(dark.prims.find((p) => p.t === 'chip')?.fill).toBe(
      light.prims.find((p) => p.t === 'chip')?.fill,
    );
    expect([dark.width, dark.height]).toEqual([light.width, light.height]);
    expect(linkStyle(link, MESSAGES.it.notation, DARK_COLORS).color).toBe(
      DARK_COLORS.relation['soddisfa'],
    );
    expect(
      linkStyle(
        { ...link, type: 'verifica', role: 'correlato' },
        MESSAGES.it.notation,
        DARK_COLORS,
      ),
    ).toMatchObject({ color: DARK_COLORS.relation.correlato });
  });
});
