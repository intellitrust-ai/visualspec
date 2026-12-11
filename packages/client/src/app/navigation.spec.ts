import { TestBed } from '@angular/core/testing';
import {
  ALL_OVERVIEW,
  decodePlace,
  encodePlace,
  Navigation,
  overviewParams,
  type Place,
} from './navigation';

describe('places in the address', () => {
  it('encodes and decodes view, document, mode, element and overview options', () => {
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

describe('overview options', () => {
  it('become a parameter only with excluded types, format identifiers', () => {
    expect(overviewParams(ALL_OVERVIEW)).toEqual({});
    expect(overviewParams({ without: ['requirement', 'plan'] })).toEqual({
      without: 'requirement,plan',
    });
    // The client does not know the types: a type the format does not have excludes nothing in the server.
    expect(decodePlace('view=all&without=adr,altro,adr,')!.overview).toEqual({
      without: ['adr', 'altro'],
    });
  });
});

describe('Navigation', () => {
  beforeEach(() => history.replaceState(null, '', '/'));

  it('goes back and forth in the browser history, with the frame of the view left', async () => {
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

  it('going back to a document finds the point where it was being read', async () => {
    const nav = TestBed.inject(Navigation);
    let reading = { line: 40, offset: 12 };
    nav.snapshot = () => ({ reading });
    const pop = () => new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.replace({ mode: 'document', path: 'spec/a.md' });
    nav.go({ mode: 'document', path: 'spec/a.md', diagram: 2, edit: true });
    expect(nav.reading()).toBeUndefined();

    reading = { line: 7, offset: 0 }; // the editor has no reading point, but it is pretended different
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

  it('a new entry can start from a frame, and `replace` can change it', async () => {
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

  it('Back and Forward remember the frame of the entry they leave', async () => {
    const nav = TestBed.inject(Navigation);
    let shown = { scale: 1, tx: 0, ty: 0 };
    nav.snapshot = () => ({ viewport: shown });
    const pop = () => new Promise((r) => addEventListener('popstate', r, { once: true }));
    nav.replace({ mode: 'graph', view: 'ADR-004' });
    nav.go({ mode: 'graph', view: 'ADR-004', focus: 'ADR-004/D1' }, { viewport: shown });

    shown = { scale: 2, tx: 3, ty: 4 }; // the user moves the view on D1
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

  it('removing the selection goes back to the entry it started from, with the current frame', async () => {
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

  it('an empty way of looking does not erase the one the entry remembers', async () => {
    const nav = TestBed.inject(Navigation);
    const pop = () => new Promise((r) => addEventListener('popstate', r, { once: true }));
    const reading = { line: 40, offset: 12 };
    // The document is still loading: `snapshot` does not know where it is being read.
    nav.snapshot = () => ({});
    nav.replace({ mode: 'document', path: 'spec/a.md' }, { reading });
    nav.go({ mode: 'document', path: 'spec/b.md' });
    let popped = pop();
    nav.back();
    await popped;
    expect(nav.reading()).toEqual(reading);

    // `replace` and `retreat` with an empty way leave the remembered one.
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

  it('`replace` with `null` forgets how the place was being looked at', () => {
    const nav = TestBed.inject(Navigation);
    const place: Place = { mode: 'document', path: 'spec/a.md', diagram: 2 };
    nav.replace({ ...place, edit: true }, { reading: { line: 4, offset: 0 } });
    nav.replace(place, null);
    expect(nav.reading()).toBeUndefined();
    expect(history.state).toEqual({ depth: 0 });
  });

  it('does not add an entry if the place does not change', () => {
    const nav = TestBed.inject(Navigation);
    nav.go({ mode: 'graph', view: 'requirements' });
    const length = history.length;
    nav.go({ mode: 'graph', view: 'requirements' });
    expect(history.length).toBe(length);
  });
});
