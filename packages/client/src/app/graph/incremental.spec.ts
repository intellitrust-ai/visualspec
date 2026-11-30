import { placeNew, type IncrementalInput } from './incremental';
import type { Box } from './shapes';

const size = { width: 100, height: 40 };
const boxes = (entries: Record<string, [number, number]>) =>
  new Map<string, Box>(Object.entries(entries).map(([id, [x, y]]) => [id, { x, y, ...size }]));
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const contains = (parent: string, child: string) => ({
  from: parent,
  to: child,
  role: 'containment' as const,
});

function run(input: Omit<IncrementalInput, 'sizes'> & { added: string[] }) {
  const out = placeNew({ ...input, sizes: new Map(input.added.map((id) => [id, size])) });
  const all = [...input.placed.values(), ...[...out.values()].map((p) => ({ ...p, ...size }))];
  // Nessun nodo nuovo si sovrappone a un altro.
  for (const [i, a] of all.entries())
    for (const b of all.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
  return out;
}

describe('posizionamento incrementale (ADR-007 D3)', () => {
  it('un figlio aggiunto va sotto il padre, accanto agli altri figli', () => {
    const out = run({
      direction: 'down',
      placed: boxes({ 'Req-1': [0, 0], 'Req-1.1': [0, 110], 'Req-1.2': [130, 110] }),
      added: ['Req-1.3'],
      links: [
        contains('Req-1', 'Req-1.1'),
        contains('Req-1', 'Req-1.2'),
        contains('Req-1', 'Req-1.3'),
      ],
    });
    expect(out.get('Req-1.3')).toEqual({ x: 260, y: 110 });
  });

  it('una decisione aggiunta va a destra del suo ADR, sotto le altre', () => {
    const out = run({
      direction: 'right',
      placed: boxes({ 'ADR-1': [0, 0], 'ADR-1/D1': [170, 0] }),
      added: ['ADR-1/D2'],
      links: [contains('ADR-1', 'ADR-1/D1'), contains('ADR-1', 'ADR-1/D2')],
    });
    expect(out.get('ADR-1/D2')).toEqual({ x: 170, y: 70 });
  });

  it('un nodo collegato va dopo i suoi vicini, nella direzione della vista', () => {
    const out = run({
      direction: 'down',
      placed: boxes({ A: [0, 0], B: [200, 0] }),
      added: ['C'],
      links: [
        { from: 'A', to: 'C', role: 'related' as const },
        { from: 'C', to: 'B', role: 'derives-from' as const },
        // Le citazioni non contano.
        { from: 'C', to: 'Z', role: 'citation' as const },
      ],
    });
    expect(out.get('C')).toEqual({ x: 100, y: 110 });
  });

  it('dal basso verso l’alto, un nodo va sotto i nodi a cui punta e sopra quelli che puntano a lui', () => {
    const out = run({
      direction: 'up',
      placed: boxes({ 'Req-5': [0, 0], 'ADR-1': [0, 110] }),
      added: ['ADR-2', 'PLAN-1', 'Req-9'],
      links: [
        { from: 'ADR-2', to: 'Req-5', role: 'related' as const },
        { from: 'PLAN-1', to: 'ADR-1', role: 'implements' as const },
        { from: 'ADR-1', to: 'Req-9', role: 'satisfies' as const },
      ],
    });
    // Accanto ad ADR-1, che occupa già il posto sotto Req-5.
    expect(out.get('ADR-2')).toEqual({ x: 120, y: 110 });
    expect(out.get('PLAN-1')).toEqual({ x: 0, y: 220 });
    expect(out.get('Req-9')).toEqual({ x: 120, y: 0 });
  });

  it('dal basso verso l’alto, un figlio va sotto il padre', () => {
    const out = run({
      direction: 'up',
      placed: boxes({ 'ADR-1': [0, 0] }),
      added: ['ADR-1/D1'],
      links: [contains('ADR-1', 'ADR-1/D1')],
    });
    expect(out.get('ADR-1/D1')).toEqual({ x: 0, y: 110 });
  });

  it('i nodi senza collegamenti vanno in una fascia sotto la vista, in ordine di identificatore', () => {
    const out = run({
      direction: 'right',
      placed: boxes({ A: [0, 0], B: [300, 200] }),
      added: ['Req-10', 'Req-2'],
      links: [],
    });
    expect(out.get('Req-2')).toEqual({ x: 0, y: 310 });
    // Il secondo prosegue lungo la fascia, oltre il primo.
    expect(out.get('Req-10')).toEqual({ x: 120, y: 310 });
  });

  it('in una vista densa cerca il primo spazio libero, senza spostare gli altri', () => {
    const placed = new Map<string, Box>();
    for (let i = 0; i < 10; i++) placed.set(`R${i}`, { x: i * 110, y: 110, ...size });
    placed.set('P', { x: 0, y: 0, ...size });
    const out = run({
      direction: 'down',
      placed,
      added: ['N'],
      links: [contains('P', 'N')],
    });
    expect(out.get('N')).toEqual({ x: 1110, y: 110 });
  });

  it('senza nodi posizionati parte dall’origine', () => {
    expect(run({ direction: 'down', placed: new Map(), added: ['A'], links: [] }).get('A')).toEqual(
      {
        x: 0,
        y: 0,
      },
    );
  });
});
