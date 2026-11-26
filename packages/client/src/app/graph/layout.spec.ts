import type { ElementRole, View, ViewNode } from '@visualspec/protocol';
import ELK from 'elkjs/lib/elk.bundled.js';
import { byId, directionOf, elkGraph, readLayout } from './layout';

const view: View = {
  id: 'ADR-004',
  nodes: [
    {
      id: 'Req-15',
      role: 'requirement',
      formatType: { id: 'requirement', label: { it: 'Requisito', en: 'Requirement' } },
      header: 'Req-15',
      title: 'R',
      external: true,
      view: 'requirements',
    },
    {
      id: 'ADR-004/D2',
      role: 'decision',
      formatType: { id: 'decision', label: { it: 'Decisione', en: 'Decision' } },
      header: 'D2',
      title: 'D2',
      external: false,
      view: 'ADR-004',
    },
    {
      id: 'ADR-004',
      role: 'record',
      formatType: { id: 'adr', label: { it: 'ADR', en: 'ADR' } },
      header: 'ADR-004',
      title: 'A',
      external: false,
      view: 'ADR-004',
    },
    {
      id: 'PLAN-1',
      role: 'change',
      formatType: { id: 'plan', label: { it: 'Piano', en: 'Plan' } },
      header: 'PLAN-1',
      title: 'P',
      external: true,
      view: 'PLAN-1',
    },
    {
      id: 'ADR-004/D10',
      role: 'decision',
      formatType: { id: 'decision', label: { it: 'Decisione', en: 'Decision' } },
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
      type: 'containment',
      role: 'containment',
      label: 'containment',
      count: 1,
    },
    {
      key: 'ADR-004>containment>ADR-004/D10',
      from: 'ADR-004',
      to: 'ADR-004/D10',
      type: 'containment',
      role: 'containment',
      label: 'containment',
      count: 1,
    },
    {
      key: 'ADR-004/D2>satisfies>Req-15',
      from: 'ADR-004/D2',
      to: 'Req-15',
      type: 'satisfies',
      role: 'satisfies',
      label: 'Soddisfa',
      count: 1,
    },
    {
      key: 'PLAN-1>implements>ADR-004',
      from: 'PLAN-1',
      to: 'ADR-004',
      type: 'implements',
      role: 'implements',
      label: 'Realizza',
      count: 1,
    },
    {
      key: 'ADR-004/D10>citation>Req-15',
      from: 'ADR-004/D10',
      to: 'Req-15',
      type: 'citation',
      role: 'citation',
      label: 'citation',
      count: 1,
    },
  ],
};
const sizes = new Map(view.nodes.map((n) => [n.id, { width: 200, height: 60 }]));

describe('layout automatico (ADR-007 D1)', () => {
  it('direzione dai ruoli dei nodi interni: requisiti e gruppi in basso, registri e cambiamenti a destra', () => {
    const v = (id: string, ...roles: [ElementRole, boolean?][]) => ({
      id,
      nodes: roles.map(([role, external = false]) => ({ role, external })) as ViewNode[],
    });
    expect(directionOf(v('requirements', ['requirement'], ['requirement']))).toBe('down');
    // Un piano esterno non cambia la direzione della vista di un requisito.
    expect(directionOf(v('Req-3', ['requirement'], ['change', true]))).toBe('down');
    expect(directionOf(v('all', ['requirement'], ['record'], ['change']))).toBe('down');
    expect(directionOf(v('ADR-004', ['record'], ['decision']))).toBe('right');
    expect(directionOf(v('PLAN-1', ['change'], ['requirement', true]))).toBe('right');
    // Le viste di OpenSpec: le capability come i requisiti, le change come un ADR.
    expect(directionOf(v('cap:auth', ['group'], ['requirement'], ['change', true]))).toBe('down');
    expect(directionOf(v('change:add-2fa', ['change'], ['decision']))).toBe('right');
    // La direzione scelta dall'utente vale su quella predefinita (ADR-007 D2).
    expect(directionOf({ ...v('ADR-004', ['record']), direction: 'up' })).toBe('up');
  });

  it('nodi e collegamenti ordinati, senza citazioni, con i nodi esterni dopo quelli del documento', () => {
    const g = elkGraph(view, sizes);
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
    const a = readLayout(await elk.layout(elkGraph(view, sizes)), view);
    const b = readLayout(await elk.layout(elkGraph(view, sizes)), view);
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
