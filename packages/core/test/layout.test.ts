import { describe, expect, it } from 'vitest';
import {
  clearView,
  emptyLayout,
  layoutChange,
  layoutDirection,
  layoutFrame,
  layoutOrphans,
  naturalCompare,
  normalizeAnchor,
  parseLayout,
  readProject,
  removeOrphans,
  resolveProject,
  serializeLayout,
  updateView,
  viewLayout,
} from '../src';

const PATH = 'spec/visualspec.layout';

describe('visualspec.layout (ADR-001)', () => {
  it("legge l'esempio di ADR-001 e lo riscrive uguale", () => {
    const text = [
      '%% visualspec:layout v1',
      '%% ADR-001 view {"direction":"up","zoom":0.8,"origin":[-40,-60]}',
      '%% ADR-001 node ADR-001/D1 {"x":0,"y":0}',
      '%% ADR-001 node Req-5 {"x":400,"y":0}',
      '%% all node ADR-001 {"x":320,"y":40}',
      '%% all node Req-1 {"x":0,"y":0}',
      '%% all edge ADR-001>correlato>Req-5 {"route":"orthogonal","points":[[200,60]],"from":"left 0.25","to":"right"}',
      '%% requirements node Req-1 {"x":0,"y":0}',
      '',
    ].join('\n');
    const file = parseLayout(text, PATH);
    expect(file.warnings).toEqual([]);
    expect(viewLayout(file, 'all')).toEqual({
      nodes: { 'ADR-001': { x: 320, y: 40 }, 'Req-1': { x: 0, y: 0 } },
      links: {
        'ADR-001>correlato>Req-5': {
          route: 'orthogonal',
          points: [[200, 60]],
          from: 'left 0.25',
          to: 'right',
        },
      },
    });
    expect(layoutDirection(file, 'ADR-001')).toBe('up');
    expect(layoutDirection(file, 'all')).toBeUndefined();
    expect(layoutFrame(file, 'ADR-001')).toEqual({ zoom: 0.8, origin: [-40, -60] });
    expect(serializeLayout(file)).toBe(text);
  });

  it('la direzione di una vista resta fissandola, e cambia tornando al layout automatico (ADR-007 D2)', () => {
    const file = emptyLayout(PATH);
    clearView(file, 'ADR-001', 'up');
    // Una vista automatica con una direzione scelta: solo la riga della vista.
    expect(viewLayout(file, 'ADR-001')).toBeUndefined();
    expect(serializeLayout(file)).toBe(
      '%% visualspec:layout v1\n%% ADR-001 view {"direction":"up"}\n',
    );
    updateView(file, 'ADR-001', { nodes: { 'ADR-001': { x: 0, y: 0 } } }, true);
    expect(layoutDirection(file, 'ADR-001')).toBe('up');
    clearView(file, 'ADR-001', 'down');
    expect(serializeLayout(file)).toBe(
      '%% visualspec:layout v1\n%% ADR-001 view {"direction":"down"}\n',
    );
    // Senza direzione vale quella predefinita, e la vista sparisce dal file.
    clearView(file, 'ADR-001');
    expect(serializeLayout(file)).toBe('%% visualspec:layout v1\n');
  });

  it("l'inquadratura sta nella riga della vista, non fissa la vista e si toglie col layout automatico", () => {
    const file = parseLayout(
      '%% visualspec:layout v1\n%% PLAN-1 view {"origin":[10,20],"direction":"right","zoom":0.8}\n',
      PATH,
    );
    expect(file.warnings).toEqual([]);
    expect(layoutFrame(file, 'PLAN-1')).toEqual({ zoom: 0.8, origin: [10, 20] });
    expect(layoutDirection(file, 'PLAN-1')).toBe('right');
    // Le proprietà sempre nello stesso ordine, zoom a due decimali e origine intera (ADR-001 D3).
    updateView(file, 'PLAN-1', { frame: { zoom: 1.2345, origin: [3.6, -4.2] } });
    expect(viewLayout(file, 'PLAN-1')).toBeUndefined();
    expect(serializeLayout(file)).toBe(
      '%% visualspec:layout v1\n%% PLAN-1 view {"direction":"right","zoom":1.23,"origin":[4,-4]}\n',
    );
    // Fissare la vista la tiene; il ritorno al layout automatico la toglie.
    updateView(file, 'PLAN-1', { nodes: { 'PLAN-1': { x: 0, y: 0 } } }, true);
    expect(layoutFrame(file, 'PLAN-1')).toBeDefined();
    clearView(file, 'PLAN-1', 'right');
    expect(serializeLayout(file)).toBe(
      '%% visualspec:layout v1\n%% PLAN-1 view {"direction":"right"}\n',
    );
    // Una riga con un'inquadratura non valida resta nel file come avviso.
    const bad = parseLayout('%% PLAN-1 view {"zoom":0,"origin":[0,0]}\n', PATH);
    expect(bad.warnings.map((w) => w.kind)).toEqual(['layout-riga-non-valida']);
    expect(layoutChange({ view: 'PLAN-1', frame: { zoom: 'x' } })).toBe('Inquadratura non valida');
    expect(layoutChange({ view: 'PLAN-1', frame: { zoom: 2, origin: [1, 2] } })).toEqual({
      view: 'PLAN-1',
      replace: false,
      nodes: {},
      links: {},
      frame: { zoom: 2, origin: [1, 2] },
    });
  });

  it('scrive in modo deterministico: ordine, numeri interi, ancoraggi normalizzati (D3)', () => {
    const file = emptyLayout(PATH);
    updateView(file, 'requirements', {
      nodes: { 'Req-10': { x: 1.6, y: 2.4 }, 'Req-2': { x: 0, y: 0 } },
      links: {
        'Req-1>contenimento>Req-10': { to: 'top', from: 'bottom', points: [[1.2, 3.7]] },
      },
    });
    updateView(file, 'ADR-001', { nodes: { 'ADR-001': { x: 5, y: 5 } } });
    updateView(file, 'all', { nodes: { 'Req-1': { x: 0, y: 0 } } });
    expect(serializeLayout(file)).toBe(
      [
        '%% visualspec:layout v1',
        '%% ADR-001 node ADR-001 {"x":5,"y":5}',
        '%% all node Req-1 {"x":0,"y":0}',
        '%% requirements node Req-2 {"x":0,"y":0}',
        '%% requirements node Req-10 {"x":2,"y":2}',
        '%% requirements edge Req-1>contenimento>Req-10 {"points":[[1,4]],"from":"bottom","to":"top"}',
        '',
      ].join('\n'),
    );
    expect(normalizeAnchor('right 0.345')).toBe('right 0.35');
    expect(normalizeAnchor('right 0.5')).toBe('right');
    expect(normalizeAnchor('right 1')).toBe('right 1');
    expect(normalizeAnchor('right 1.5')).toBeUndefined();
    expect(normalizeAnchor('middle')).toBeUndefined();
  });

  it('confronta i numeri come numeri e senza distinguere maiuscole e minuscole', () => {
    expect(['Req-10', 'all', 'Req-2', 'ADR-001', 'requirements'].sort(naturalCompare)).toEqual([
      'ADR-001',
      'all',
      'Req-2',
      'Req-10',
      'requirements',
    ]);
  });

  it('conserva le righe non valide e le altre righe, e segnala i duplicati (D2, D4)', () => {
    const text = [
      'righe scritte a mano',
      '%% all node Req-1 {"x":0,"y":0}',
      '%% all node Req-1 {"x":9,"y":9}',
      '%% all node Req-2 {"x":"a","y":0}',
      '%% all edge Req-1 {"route":"straight"}',
      '%% all edge A>b>C {"route":"curva"}',
      '%% all edge A>b>C {"from":"left 2"}',
      '%% commento qualunque',
      '%% all node Req-3 {non json}',
      '%% all view {"direction":"left"}',
      '%% all view {"direction":"up"}',
      '%% all view {"direction":"down"}',
    ].join('\n');
    const file = parseLayout(text, PATH);
    expect(viewLayout(file, 'all')?.nodes).toEqual({ 'Req-1': { x: 0, y: 0 } });
    expect(file.warnings.map((w) => [w.kind, w.line])).toEqual([
      ['layout-voce-duplicata', 3],
      ['layout-riga-non-valida', 4],
      ['layout-riga-non-valida', 5],
      ['layout-riga-non-valida', 6],
      ['layout-riga-non-valida', 7],
      ['layout-riga-non-valida', 8],
      ['layout-riga-non-valida', 9],
      ['layout-riga-non-valida', 10],
      ['layout-voce-duplicata', 12],
    ]);
    expect(layoutDirection(file, 'all')).toBe('up');
    expect(file.warnings[0]).toMatchObject({ params: { view: 'all', key: 'Req-1' }, path: PATH });
    // Le righe conservate vanno in fondo, nell'ordine originale; il duplicato si toglie.
    expect(serializeLayout(file).split('\n')).toEqual([
      '%% visualspec:layout v1',
      '%% all view {"direction":"up"}',
      '%% all node Req-1 {"x":0,"y":0}',
      'righe scritte a mano',
      '%% all node Req-2 {"x":"a","y":0}',
      '%% all edge Req-1 {"route":"straight"}',
      '%% all edge A>b>C {"route":"curva"}',
      '%% all edge A>b>C {"from":"left 2"}',
      '%% commento qualunque',
      '%% all node Req-3 {non json}',
      '%% all view {"direction":"left"}',
      '',
    ]);
  });

  it('tollera BOM e fine riga CRLF', () => {
    const file = parseLayout(
      '\uFEFF%% visualspec:layout v1\r\n%% all node Req-1 {"x":1,"y":2}\r\n',
      PATH,
    );
    expect(file.warnings).toEqual([]);
    expect(viewLayout(file, 'all')?.nodes['Req-1']).toEqual({ x: 1, y: 2 });
  });

  it('fissa una vista per intero, aggiorna le voci e la riporta automatica (ADR-007 D2)', () => {
    const file = emptyLayout(PATH);
    expect(viewLayout(file, 'all')).toBeUndefined();
    updateView(file, 'all', { nodes: { A: { x: 0, y: 0 }, B: { x: 1, y: 1 } } }, true);
    updateView(file, 'all', { nodes: { B: { x: 5, y: 5 } } });
    expect(viewLayout(file, 'all')?.nodes).toEqual({ A: { x: 0, y: 0 }, B: { x: 5, y: 5 } });
    updateView(file, 'all', { nodes: { C: { x: 0, y: 0 } } }, true);
    expect(viewLayout(file, 'all')?.nodes).toEqual({ C: { x: 0, y: 0 } });
    clearView(file, 'all');
    expect(viewLayout(file, 'all')).toBeUndefined();
    expect(serializeLayout(file)).toBe('%% visualspec:layout v1\n');
  });

  it('controlla le richieste di salvataggio', () => {
    expect(
      layoutChange({
        view: 'all',
        nodes: { 'Req-1': { x: 1.4, y: 2 } },
        links: { 'A>b>C': { route: 'orthogonal', from: 'top 0.333' } },
      }),
    ).toEqual({
      view: 'all',
      replace: false,
      nodes: { 'Req-1': { x: 1, y: 2 } },
      links: { 'A>b>C': { route: 'orthogonal', from: 'top 0.33' } },
    });
    expect(layoutChange({ view: 'con spazio' })).toBeTypeOf('string');
    expect(layoutChange({ view: 'all', nodes: { 'Req 1': { x: 0, y: 0 } } })).toBeTypeOf('string');
    expect(layoutChange({ view: 'all', nodes: { A: { x: Infinity, y: 0 } } })).toBeTypeOf('string');
    expect(layoutChange({ view: 'all', links: { 'A>C': {} } })).toBeTypeOf('string');
    expect(layoutChange({ view: 'all', replace: 'sì' })).toBeTypeOf('string');
    expect(layoutChange(null)).toBeTypeOf('string');
    // Una chiave come `__proto__` resta una voce qualunque.
    const r = layoutChange(JSON.parse('{"view":"all","nodes":{"__proto__":{"x":1,"y":1}}}'));
    expect(typeof r !== 'string' && Object.keys(r.nodes)).toEqual(['__proto__']);
  });

  it('trova ed elimina le voci orfane (D4)', () => {
    const project = resolveProject(
      readProject([
        {
          path: 'spec/requirements.md',
          text: '# R\n\n## Requisito 1 - A\n\n## Requisito 1.1 - B\n\nVedi Req-1.\n',
        },
      ]),
    );
    const file = parseLayout(
      [
        '%% requirements node Req-1 {"x":0,"y":0}',
        '%% requirements node Req-1.1 {"x":0,"y":0}',
        '%% requirements node Req-9 {"x":0,"y":0}',
        '%% requirements edge Req-1>contenimento>Req-1.1 {}',
        // Una citazione resta: la vista con tutte le relazioni la mostra.
        '%% requirements edge Req-1.1>citazione>Req-1 {}',
        '%% requirements edge Req-1>correlato>Req-1.1 {}',
        '%% ADR-009 node ADR-009 {"x":0,"y":0}',
        '%% ADR-009 view {"direction":"up"}',
        '%% requirements view {"direction":"up"}',
      ].join('\n'),
      PATH,
    );
    expect(layoutOrphans(file, project)).toEqual([
      { view: 'requirements', type: 'node', key: 'Req-9' },
      { view: 'requirements', type: 'edge', key: 'Req-1>correlato>Req-1.1' },
      { view: 'ADR-009', type: 'view', key: 'view' },
      { view: 'ADR-009', type: 'node', key: 'ADR-009' },
    ]);
    expect(removeOrphans(file, project)).toBe(4);
    expect(layoutOrphans(file, project)).toEqual([]);
    expect([...file.views.keys()]).toEqual(['requirements']);
  });
});
