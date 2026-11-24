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
      { mode: 'graph', view: 'all', overview: { without: ['registro'] } },
    ];
    for (const p of places) expect(decodePlace(encodePlace(p))).toEqual(p);
    expect(encodePlace(places[3]!)).toBe('view=all&without=registro');
    expect(decodePlace('')).toBeUndefined();
  });
});

describe("opzioni della vista d'insieme", () => {
  it('diventano un parametro solo con ruoli esclusi', () => {
    expect(overviewParams(ALL_OVERVIEW)).toEqual({});
    expect(overviewParams({ without: ['requisito', 'cambiamento'] })).toEqual({
      without: 'requisito,cambiamento',
    });
    expect(decodePlace('view=all&without=registro,altro')!.overview).toEqual({
      without: ['registro'],
    });
  });
});

describe('Navigation', () => {
  beforeEach(() => history.replaceState(null, '', '/'));

  it("va avanti e indietro sulla cronologia del browser, con l'inquadratura della vista lasciata", async () => {
    const nav = TestBed.inject(Navigation);
    expect(nav.place()).toBeUndefined();
    nav.replace({ mode: 'graph', view: 'requirements' });
    expect(location.search).toBe('?view=requirements');
    expect(nav.canGoBack()).toBe(false);

    nav.go({ mode: 'graph', view: 'ADR-004' }, { scale: 0.5, tx: 10, ty: 20 });
    expect(location.search).toBe('?view=ADR-004');
    expect(nav.canGoBack()).toBe(true);

    const popped = new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.back();
    await popped;
    expect(nav.place()).toEqual({ mode: 'graph', view: 'requirements' });
    expect(nav.viewport()).toEqual({ scale: 0.5, tx: 10, ty: 20 });
    expect(nav.canGoBack()).toBe(false);
  });

  it('non aggiunge una voce se il luogo non cambia', () => {
    const nav = TestBed.inject(Navigation);
    nav.go({ mode: 'graph', view: 'requirements' });
    const length = history.length;
    nav.go({ mode: 'graph', view: 'requirements' });
    expect(history.length).toBe(length);
  });
});
