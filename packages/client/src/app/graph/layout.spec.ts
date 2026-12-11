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

describe('automatic layout (ADR-007 D1)', () => {
  it('direction from the structure of the internal nodes, not from the format (ADR-007 D1)', () => {
    const format = formatNotation(FAKE_FORMAT);
    const v = (id: string, ...nodes: Partial<ViewNode>[]) => ({
      id,
      nodes: nodes.map((n) => ({ external: false, ...n })) as ViewNode[],
    });
    // A container of parts lays the view out from left to right, with the parts in a column.
    expect(
      directionOf(
        v('r:pane', { type: 'ricetta', parts: 2 }, { type: 'passo', part: true }),
        format,
      ),
    ).toBe('right');
    // A type that contains autonomous elements lays it out from top to bottom, even without children in the view.
    expect(directionOf(v('d:frigo', { type: 'dispensa' }, { type: 'ingrediente' }), format)).toBe(
      'down',
    );
    expect(directionOf(v('d:frigo', { type: 'dispensa' }), format)).toBe('down');
    // The others from left to right; external nodes do not count.
    expect(
      directionOf(
        v('i:sale', { type: 'ingrediente' }, { type: 'dispensa', external: true }),
        format,
      ),
    ).toBe('right');
    // The overview from top to bottom.
    expect(directionOf(v('all', { type: 'ricetta', parts: 1 }), format)).toBe('down');
    // The direction chosen by the user wins over the default one (ADR-007 D2).
    expect(
      directionOf({ ...v('r:pane', { type: 'ricetta', parts: 0 }), direction: 'up' }, format),
    ).toBe('up');
  });

  it('sorted nodes and links, without citations, with external nodes after the document ones', () => {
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
    expect(plan.sources).toEqual(['ADR-004']); // reversed: the external plan goes to the right
    expect(g.layoutOptions!['elk.direction']).toBe('RIGHT');
    expect(byId('Req-2', 'Req-10')).toBeLessThan(0);
  });

  it('the same input gives the same layout, and reversed links go back to their direction', async () => {
    const elk = new ELK();
    const a = readLayout(await elk.layout(elkGraph(view, sizes, 'right')), view);
    const b = readLayout(await elk.layout(elkGraph(view, sizes, 'right')), view);
    expect([...a.nodes]).toEqual([...b.nodes]);
    const adr = a.nodes.get('ADR-004')!;
    const plan = a.nodes.get('PLAN-1')!;
    expect(plan.x).toBeGreaterThan(adr.x); // external node to the right
    const route = a.links.get('PLAN-1>implements>ADR-004')!;
    expect(route.start.x).toBeGreaterThanOrEqual(plan.x - 1); // parte dal piano
    expect(route.end.x).toBeLessThanOrEqual(adr.x + 201); // arriva all'ADR
    expect(a.links.has('ADR-004/D10>citation>Req-15')).toBe(false);
  });

  it('bottom to top the arrows go up and the children stay below the parent', async () => {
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
    // Containment goes back to its direction: from parent to child.
    const route = a.links.get('ADR-004>containment>ADR-004/D2')!;
    expect(route.start.y).toBeLessThan(route.end.y);
  });
});
