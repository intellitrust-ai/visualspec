import type { View, ViewNode } from '@visualspec/protocol';
import ELK from 'elkjs/lib/elk.bundled.js';
import { FAKE_FORMAT } from '../../testing/fake-format';
import { byId, directionOf, elkGraph, readLayout } from './layout';
import { formatNotation } from './notation';

const view: View = {
  id: 'ADR-004',
  nodes: [
    {
      id: 'Req-15',
      type: 'requirement',
      header: 'Req-15',
      title: 'R',
      external: true,
      view: 'requirements',
    },
    {
      id: 'ADR-004/D2',
      type: 'decision',
      part: true,
      header: 'D2',
      title: 'D2',
      external: false,
      view: 'ADR-004',
    },
    {
      id: 'ADR-004',
      type: 'adr',
      parts: 2,
      header: 'ADR-004',
      title: 'A',
      external: false,
      view: 'ADR-004',
    },
    {
      id: 'PLAN-1',
      type: 'plan',
      header: 'PLAN-1',
      title: 'P',
      external: true,
      view: 'PLAN-1',
    },
    {
      id: 'ADR-004/D10',
      type: 'decision',
      part: true,
      header: 'D10',
      title: 'D10',
      external: false,
      view: 'ADR-004',
    },
  ],
  links: [
    {
      key: 'ADR-004>containment>ADR-004/D2',
      from: 'ADR-004',
      to: 'ADR-004/D2',
      kind: 'containment',
      type: 'containment',
      count: 1,
    },
    {
      key: 'ADR-004>containment>ADR-004/D10',
      from: 'ADR-004',
      to: 'ADR-004/D10',
      kind: 'containment',
      type: 'containment',
      count: 1,
    },
    {
      key: 'ADR-004/D2>satisfies>Req-15',
      from: 'ADR-004/D2',
      to: 'Req-15',
      kind: 'typed',
      type: 'satisfies',
      count: 1,
    },
    {
      key: 'PLAN-1>implements>ADR-004',
      from: 'PLAN-1',
      to: 'ADR-004',
      kind: 'typed',
      type: 'implements',
      count: 1,
    },
    {
      key: 'ADR-004/D10>citation>Req-15',
      from: 'ADR-004/D10',
      to: 'Req-15',
      kind: 'citation',
      type: 'citation',
      count: 1,
    },
  ],
};
const sizes = new Map(view.nodes.map((n) => [n.id, { width: 200, height: 60 }]));

describe('layout automatico (ADR-007 D1)', () => {
  it('direzione dalla struttura dei nodi interni, non dal formato (ADR-007 D1)', () => {
    const format = formatNotation(FAKE_FORMAT);
    const v = (id: string, ...nodes: Partial<ViewNode>[]) => ({
      id,
      nodes: nodes.map((n) => ({ external: false, ...n })) as ViewNode[],
    });
    // Un contenitore di parti dispone la vista da sinistra a destra, con le parti in colonna.
    expect(
      directionOf(
        v('r:pane', { type: 'ricetta', parts: 2 }, { type: 'passo', part: true }),
        format,
      ),
    ).toBe('right');
    // Un tipo che contiene elementi autonomi la dispone dall'alto in basso, anche senza figli nella vista.
    expect(directionOf(v('d:frigo', { type: 'dispensa' }, { type: 'ingrediente' }), format)).toBe(
      'down',
    );
    expect(directionOf(v('d:frigo', { type: 'dispensa' }), format)).toBe('down');
    // Gli altri da sinistra a destra; i nodi esterni non contano.
    expect(
      directionOf(
        v('i:sale', { type: 'ingrediente' }, { type: 'dispensa', external: true }),
        format,
      ),
    ).toBe('right');
    // La vista d'insieme dall'alto in basso.
    expect(directionOf(v('all', { type: 'ricetta', parts: 1 }), format)).toBe('down');
    // La direzione scelta dall'utente vale su quella predefinita (ADR-007 D2).
    expect(
      directionOf({ ...v('r:pane', { type: 'ricetta', parts: 0 }), direction: 'up' }, format),
    ).toBe('up');
  });

  it('nodi e collegamenti ordinati, senza citazioni, con i nodi esterni dopo quelli del documento', () => {
    const g = elkGraph(view, sizes, 'right');
    expect(g.children!.map((c) => c.id)).toEqual([
      'ADR-004',
      'ADR-004/D2',
      'ADR-004/D10',
      'PLAN-1',
      'Req-15',
    ]);
    expect(g.edges!.map((e) => e.id)).not.toContain('ADR-004/D10>citation>Req-15');
    const plan = g.edges!.find((e) => e.id === 'PLAN-1>implements>ADR-004')!;
    expect(plan.sources).toEqual(['ADR-004']); // invertito: il piano esterno va a destra
    expect(g.layoutOptions!['elk.direction']).toBe('RIGHT');
    expect(byId('Req-2', 'Req-10')).toBeLessThan(0);
  });

  it('lo stesso input dà lo stesso layout, e i collegamenti invertiti tornano nel loro verso', async () => {
    const elk = new ELK();
    const a = readLayout(await elk.layout(elkGraph(view, sizes, 'right')), view);
    const b = readLayout(await elk.layout(elkGraph(view, sizes, 'right')), view);
    expect([...a.nodes]).toEqual([...b.nodes]);
    const adr = a.nodes.get('ADR-004')!;
    const plan = a.nodes.get('PLAN-1')!;
    expect(plan.x).toBeGreaterThan(adr.x); // nodo esterno a destra
    const route = a.links.get('PLAN-1>implements>ADR-004')!;
    expect(route.start.x).toBeGreaterThanOrEqual(plan.x - 1); // parte dal piano
    expect(route.end.x).toBeLessThanOrEqual(adr.x + 201); // arriva all'ADR
    expect(a.links.has('ADR-004/D10>citation>Req-15')).toBe(false);
  });

  it("dal basso verso l'alto le frecce salgono e i figli stanno sotto il padre", async () => {
    const g = elkGraph(view, sizes, 'up');
    expect(g.layoutOptions!['elk.direction']).toBe('UP');
    const edge = (key: string) => g.edges!.find((e) => e.id === key)!;
    expect(edge('ADR-004>containment>ADR-004/D2').sources).toEqual(['ADR-004/D2']);
    expect(edge('PLAN-1>implements>ADR-004').sources).toEqual(['PLAN-1']);
    const a = readLayout(await new ELK().layout(g), view);
    const y = (id: string) => a.nodes.get(id)!.y;
    expect(y('Req-15')).toBeLessThan(y('ADR-004/D2'));
    expect(y('ADR-004')).toBeLessThan(y('ADR-004/D2'));
    expect(y('ADR-004')).toBeLessThan(y('PLAN-1'));
    // Il contenimento torna nel suo verso: dal padre al figlio.
    const route = a.links.get('ADR-004>containment>ADR-004/D2')!;
    expect(route.start.y).toBeLessThan(route.end.y);
  });
});
