import { TestBed } from '@angular/core/testing';
import {
  ALL_OVERVIEW,
  decodePlace,
  encodePlace,
  Navigation,
  overviewParams,
  type Place,
} from './navigation';

describe("luoghi nell'indirizzo", () => {
  it("codifica e decodifica vista, documento, modo, elemento e opzioni della vista d'insieme", () => {
    const places: Place[] = [
      { mode: 'graph', view: 'ADR-004', path: 'adr/ADR-004.md', focus: 'ADR-004/D2' },
      { mode: 'document', view: 'requirements', path: 'requirements.md' },
      { mode: 'document', path: 'model.md' },
      { mode: 'graph', view: 'all', overview: { without: ['record'] } },
    ];
    for (const p of places) expect(decodePlace(encodePlace(p))).toEqual(p);
    expect(encodePlace(places[3]!)).toBe('view=all&without=record');
    expect(decodePlace('')).toBeUndefined();
  });
});

describe("opzioni della vista d'insieme", () => {
  it('diventano un parametro solo con tipi esclusi, identificatori del formato', () => {
    expect(overviewParams(ALL_OVERVIEW)).toEqual({});
    expect(overviewParams({ without: ['requirement', 'plan'] })).toEqual({
      without: 'requirement,plan',
    });
    // Il client non conosce i tipi: un tipo che il formato non ha non esclude niente nel server.
    expect(decodePlace('view=all&without=adr,altro,adr,')!.overview).toEqual({
      without: ['adr', 'altro'],
    });
  });
});

describe('Navigation', () => {
  beforeEach(() => history.replaceState(null, '', '/'));

  it("va avanti e indietro sulla cronologia del browser, con l'inquadratura della vista lasciata", async () => {
    const nav = TestBed.inject(Navigation);
    nav.snapshot = () => ({ viewport: { scale: 0.5, tx: 10, ty: 20 } });
    expect(nav.place()).toBeUndefined();
    nav.replace({ mode: 'graph', view: 'requirements' });
    expect(location.search).toBe('?view=requirements');
    expect(nav.canGoBack()).toBe(false);

    nav.go({ mode: 'graph', view: 'ADR-004' });
    expect(location.search).toBe('?view=ADR-004');
    expect(nav.canGoBack()).toBe(true);

    const popped = new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.back();
    await popped;
    expect(nav.place()).toEqual({ mode: 'graph', view: 'requirements' });
    expect(nav.viewport()).toEqual({ scale: 0.5, tx: 10, ty: 20 });
    expect(nav.canGoBack()).toBe(false);
  });

  it('tornando a un documento si ritrova il punto in cui lo si leggeva', async () => {
    const nav = TestBed.inject(Navigation);
    let reading = { line: 40, offset: 12 };
    nav.snapshot = () => ({ reading });
    const pop = () => new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.replace({ mode: 'document', path: 'spec/a.md' });
    nav.go({ mode: 'document', path: 'spec/a.md', diagram: 2, edit: true });
    expect(nav.reading()).toBeUndefined();

    reading = { line: 7, offset: 0 }; // l'editor non ha un punto di lettura, ma lo si finge diverso
    let popped = pop();
    nav.back();
    await popped;
    expect(nav.place()).toEqual({ mode: 'document', path: 'spec/a.md' });
    expect(nav.reading()).toEqual({ line: 40, offset: 12 });

    popped = pop();
    history.forward();
    await popped;
    expect(nav.reading()).toEqual({ line: 7, offset: 0 });
  });

  it("una voce nuova può partire da un'inquadratura, e `replace` può cambiarla", async () => {
    const nav = TestBed.inject(Navigation);
    const here = { scale: 1, tx: 5, ty: 6 };
    nav.snapshot = () => ({ viewport: here });
    nav.replace({ mode: 'graph', view: 'ADR-004' });
    nav.go({ mode: 'graph', view: 'ADR-004', focus: 'ADR-004/D2' }, { viewport: here });
    expect(location.search).toBe('?view=ADR-004&focus=ADR-004%2FD2');
    expect(nav.viewport()).toEqual(here);
    expect(history.state).toEqual({ depth: 1, viewport: here, from: 'view=ADR-004' });

    const moved = { scale: 2, tx: 0, ty: 0 };
    nav.replace({ mode: 'graph', view: 'ADR-004' }, { viewport: moved });
    expect(location.search).toBe('?view=ADR-004');
    expect(nav.viewport()).toEqual(moved);
    expect(history.state).toEqual({ depth: 1, viewport: moved, from: 'view=ADR-004' });

    nav.snapshot = undefined;
    const popped = new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.back();
    await popped;
    expect(nav.place()).toEqual({ mode: 'graph', view: 'ADR-004' });
    expect(nav.viewport()).toEqual(here);
  });

  it("Indietro e Avanti ricordano l'inquadratura della voce che lasciano", async () => {
    const nav = TestBed.inject(Navigation);
    let shown = { scale: 1, tx: 0, ty: 0 };
    nav.snapshot = () => ({ viewport: shown });
    const pop = () => new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.replace({ mode: 'graph', view: 'ADR-004' });
    nav.go({ mode: 'graph', view: 'ADR-004', focus: 'ADR-004/D1' }, { viewport: shown });

    shown = { scale: 2, tx: 3, ty: 4 }; // l'utente sposta la vista su D1
    let popped = pop();
    nav.back();
    await popped;
    expect(nav.viewport()).toEqual({ scale: 1, tx: 0, ty: 0 });

    shown = { scale: 1, tx: 0, ty: 0 };
    popped = pop();
    history.forward();
    await popped;
    expect(nav.place()?.focus).toBe('ADR-004/D1');
    expect(nav.viewport()).toEqual({ scale: 2, tx: 3, ty: 4 });
    expect((history.state as { viewport: unknown }).viewport).toEqual({ scale: 2, tx: 3, ty: 4 });
  });

  it('togliendo la selezione si torna alla voce da cui si era partiti, con l’inquadratura attuale', async () => {
    const nav = TestBed.inject(Navigation);
    const view: Place = { mode: 'graph', view: 'ADR-004' };
    nav.replace(view);
    nav.go({ ...view, focus: 'ADR-004/D1' });
    expect(nav.cameFrom(view)).toBe(true);
    expect(nav.cameFrom({ ...view, focus: 'ADR-004/D2' })).toBe(false);

    const popped = new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.retreat({ viewport: { scale: 3, tx: 1, ty: 1 } });
    await popped;
    expect(nav.place()).toEqual(view);
    expect(nav.viewport()).toEqual({ scale: 3, tx: 1, ty: 1 });
  });

  it('un modo di guardare vuoto non cancella quello che la voce ricorda', async () => {
    const nav = TestBed.inject(Navigation);
    const pop = () => new Promise((r) => addEventListener('popstate', r, { once: true }));
    const reading = { line: 40, offset: 12 };
    // Il documento sta ancora caricando: `snapshot` non sa dove si legge.
    nav.snapshot = () => ({});
    nav.replace({ mode: 'document', path: 'spec/a.md' }, { reading });
    nav.go({ mode: 'document', path: 'spec/b.md' });
    let popped = pop();
    nav.back();
    await popped;
    expect(nav.reading()).toEqual(reading);

    // `replace` e `retreat` con un modo vuoto lasciano quello ricordato.
    const viewport = { scale: 1, tx: 2, ty: 3 };
    const view: Place = { mode: 'graph', view: 'ADR-004' };
    nav.replace(view, { viewport });
    nav.replace(view, {});
    expect(nav.viewport()).toEqual(viewport);
    nav.go({ ...view, focus: 'ADR-004/D1' });
    popped = pop();
    nav.retreat({});
    await popped;
    expect(nav.place()).toEqual(view);
    expect(nav.viewport()).toEqual(viewport);
  });

  it('`replace` con `null` dimentica come si guardava il luogo', () => {
    const nav = TestBed.inject(Navigation);
    const place: Place = { mode: 'document', path: 'spec/a.md', diagram: 2 };
    nav.replace({ ...place, edit: true }, { reading: { line: 4, offset: 0 } });
    nav.replace(place, null);
    expect(nav.reading()).toBeUndefined();
    expect(history.state).toEqual({ depth: 0 });
  });

  it('non aggiunge una voce se il luogo non cambia', () => {
    const nav = TestBed.inject(Navigation);
    nav.go({ mode: 'graph', view: 'requirements' });
    const length = history.length;
    nav.go({ mode: 'graph', view: 'requirements' });
    expect(history.length).toBe(length);
  });
});
