import type { View, ViewOptions } from '@visualspec/protocol';
import { describe, expect, it } from 'vitest';
import { projectView, readProject, resolveProject, viewIds } from '../src';

const project = resolveProject(
  readProject([
    {
      path: 'spec/requirements.md',
      text: `# Requisiti

## Requisito 1 - Accesso
- **Priorità:** alta
- **Stato:** ✅ accettato

## Requisito 1.1 - Blocco
- **Priorità:** media

## Requisito 1.2 - Credenziali
- **Priorità:** bassa

## Requisito 2 - Profilo
- **Correlato:** Req-1

Cita Req-1, ma la relazione tipizzata la nasconde, e ADR-2.
`,
    },
    {
      path: 'spec/requirements/REQ-3-ricerca.md',
      text: '# Requisito 3 - Ricerca\n- **Presuppone:** Req-2\n\n## Requisito 3.1 - Filtri\n\nCita Req-1.1.\n',
    },
    {
      path: 'spec/adr/ADR-001-token.md',
      text: `# ADR 001 - Token
- **Stato:** accettato
- **Soddisfa:** Req-1

## Decisioni

### D1 - Token brevi
Vedi Req-2 e D2.

### D2 - Rinnovo
- **Soddisfa:** Req-1.1
`,
    },
    {
      path: 'spec/adr/ADR-002-due-fattori.md',
      text: '# ADR 002 - Due fattori\n- **Stato:** superato\n- **Presuppone:** ADR-1 D1, ADR-1 D2\n',
    },
    {
      path: 'spec/plans/PLAN-1-prima.md',
      text: '# PLAN 1 - Prima\n- **Realizza:** Req-1.*, [ADR-1 D2](../adr/ADR-001-token.md#d2), Req-3\n',
    },
  ]),
);

const view = (id: string, options?: ViewOptions) => projectView(project, id, options)!;
const nodes = (v: View) => v.nodes.map((n) => (n.external ? `(${n.id})` : n.id));
const links = (v: View) =>
  v.links.map(
    (l) =>
      `${l.key}${l.count > 1 ? ` x${l.count}` : ''}${l.parts ? ` [${l.parts.join(' ')}]` : ''}${l.descendants ? ` +${l.descendants}` : ''}`,
  );

describe('views (model.md, section 5)', () => {
  it('every node has type, part and header; every link its kind (ADR-012 D2, ADR-013 D2)', () => {
    const v = view('ADR-001', { citations: true });
    expect(v.nodes.map((n) => [n.id, n.type, !!n.part, n.parts, n.header])).toEqual([
      ['ADR-001', 'adr', false, 2, 'ADR-001'],
      ['ADR-001/D1', 'decision', true, undefined, 'D1'],
      ['ADR-001/D2', 'decision', true, undefined, 'D2'],
      ['Req-1', 'requirement', false, undefined, 'Req-1'],
      ['Req-1.1', 'requirement', false, undefined, 'Req-1.1'],
      ['Req-2', 'requirement', false, undefined, 'Req-2'],
      ['ADR-002', 'adr', false, 0, 'ADR-002'],
      ['PLAN-1', 'plan', false, undefined, 'PLAN-1'],
    ]);
    expect(Object.fromEntries(v.links.map((l) => [l.key, l.kind]))).toEqual({
      'ADR-001>satisfies>Req-1': 'typed',
      'ADR-001>containment>ADR-001/D1': 'containment',
      'ADR-001>containment>ADR-001/D2': 'containment',
      'ADR-001/D1>citation>Req-2': 'citation',
      'ADR-001/D1>citation>ADR-001/D2': 'citation',
      'ADR-001/D2>satisfies>Req-1.1': 'typed',
      'ADR-002>depends-on>ADR-001/D1': 'typed',
      'ADR-002>depends-on>ADR-001/D2': 'typed',
      'PLAN-1>implements>ADR-001/D2': 'typed',
    });
  });

  it('lists the container views: the overview, the folders, the documents and their elements (ADR-012 D5)', () => {
    expect(viewIds(project)).toEqual([
      'all',
      'dir:adr',
      'dir:plans',
      'dir:requirements',
      'ADR-001',
      'ADR-002',
      'PLAN-1',
      // requirements.md has several main elements: it has its own view, and its elements are listed under it.
      'doc:requirements.md',
      'Req-1',
      'Req-2',
      'Req-3',
    ]);
    // Every element has its view, with what it contains; a part does not, it exists only in its container.
    expect(nodes(view('Req-1', { external: false }))).toEqual(['Req-1', 'Req-1.1', 'Req-1.2']);
    expect(projectView(project, 'ADR-009')).toBeUndefined();
    expect(projectView(project, 'ADR-001/D1')).toBeUndefined();
    expect(projectView(project, 'dir:assente')).toBeUndefined();
  });

  it('view of a document with several elements: all its elements, with the hierarchy and the external nodes (Requirement 4.2)', () => {
    const v = view('doc:requirements.md');
    expect(nodes(v)).toEqual([
      'Req-1',
      'Req-1.1',
      'Req-1.2',
      'Req-2',
      '(Req-3)',
      '(ADR-001)',
      '(PLAN-1)',
    ]);
    expect(links(v)).toEqual([
      'Req-1>containment>Req-1.1',
      'Req-1>containment>Req-1.2',
      'Req-2>related>Req-1',
      'Req-3>depends-on>Req-2',
      'ADR-001>satisfies>Req-1',
      'ADR-001>satisfies>Req-1.1 [D2]',
      // Towards internal requirements `Req-1.*` is not gathered: each shows the incoming relation (Requirement 9.2).
      'PLAN-1>implements>Req-1',
      'PLAN-1>implements>Req-1.1',
      'PLAN-1>implements>Req-1.2',
    ]);
    const req1 = v.nodes[0]!;
    expect(req1).toEqual({
      id: 'Req-1',
      type: 'requirement',
      header: 'Req-1',
      title: 'Accesso',
      status: 'accepted',
      values: { priority: 'high' },
      external: false,
      view: 'Req-1',
    });
    expect(v.nodes.find((n) => n.id === 'Req-3')!.view).toBe('Req-3');
  });

  it('view of a folder: the elements of its documents, with the external nodes (Requirement 4.2)', () => {
    expect(nodes(view('dir:requirements'))).toEqual(['Req-3', 'Req-3.1', '(Req-2)', '(PLAN-1)']);
  });

  it('view of a requirement file: the main requirement, the children and the external ones', () => {
    expect(nodes(view('Req-3'))).toEqual(['Req-3', 'Req-3.1', '(Req-2)', '(PLAN-1)']);
    expect(links(view('Req-3'))).toEqual([
      'Req-3>containment>Req-3.1',
      'Req-3>depends-on>Req-2',
      'PLAN-1>implements>Req-3',
    ]);
  });

  it('view of an ADR: the ADR, the decisions it contains and the external ones as a single node (Requirement 4.1)', () => {
    const v = view('ADR-001', { citations: true });
    expect(nodes(v)).toEqual([
      'ADR-001',
      'ADR-001/D1',
      'ADR-001/D2',
      '(Req-1)',
      '(Req-1.1)',
      '(Req-2)',
      '(ADR-002)',
      '(PLAN-1)',
    ]);
    expect(links(v)).toEqual([
      'ADR-001>containment>ADR-001/D1',
      'ADR-001>containment>ADR-001/D2',
      'ADR-001>satisfies>Req-1',
      'ADR-001/D1>citation>Req-2',
      'ADR-001/D1>citation>ADR-001/D2',
      'ADR-001/D2>satisfies>Req-1.1',
      'ADR-002>depends-on>ADR-001/D1',
      'ADR-002>depends-on>ADR-001/D2',
      'PLAN-1>implements>ADR-001/D2',
    ]);
    expect(v.nodes[0]).toMatchObject({ parts: 2, status: 'accepted' });
    expect(v.nodes.find((n) => n.id === 'ADR-002')).toMatchObject({
      status: 'superseded',
      external: true,
    });
  });

  it("view of a plan: `Req-N.*` gathered on Req-N's node, decisions on their ADR's node (Requirement 4.4)", () => {
    const v = view('PLAN-1');
    expect(nodes(v)).toEqual(['PLAN-1', '(Req-1)', '(Req-3)', '(ADR-001)']);
    expect(links(v)).toEqual([
      'PLAN-1>implements>Req-1 x3 +2',
      'PLAN-1>implements>ADR-001 [D2]',
      'PLAN-1>implements>Req-3',
    ]);
  });

  it('view of the ADR folder: all the ADRs with their decisions, external requirements and plans (Requirement 4.2)', () => {
    const v = view('dir:adr');
    expect(nodes(v)).toEqual([
      'ADR-001',
      'ADR-001/D1',
      'ADR-001/D2',
      'ADR-002',
      '(Req-1)',
      '(Req-1.1)',
      '(PLAN-1)',
    ]);
    expect(links(v)).toEqual([
      'ADR-001>containment>ADR-001/D1',
      'ADR-001>containment>ADR-001/D2',
      'ADR-001>satisfies>Req-1',
      'ADR-001/D2>satisfies>Req-1.1',
      'ADR-002>depends-on>ADR-001/D1',
      'ADR-002>depends-on>ADR-001/D2',
      'PLAN-1>implements>ADR-001/D2',
    ]);
  });

  it('view of the plans folder: all the plans, with what they implement as external nodes (Requirement 4.4)', () => {
    const v = view('dir:plans');
    expect(nodes(v)).toEqual(['PLAN-1', '(Req-1)', '(Req-3)', '(ADR-001)']);
    expect(links(v)).toEqual([
      'PLAN-1>implements>Req-1 x3 +2',
      'PLAN-1>implements>ADR-001 [D2]',
      'PLAN-1>implements>Req-3',
    ]);
  });

  it("a document with a single element opens the element's view; a folder without elements has no view", () => {
    const p = resolveProject(
      readProject([
        { path: 'spec/requirements.md', text: '# Requisiti\n\n## Requisito 1 - A\n' },
        { path: 'spec/note/idee.md', text: '# Idee\n' },
      ]),
    );
    expect(viewIds(p)).toEqual(['all', 'Req-1']);
    expect(projectView(p, 'doc:requirements.md')).toBeUndefined();
    expect(projectView(p, 'dir:note')).toBeUndefined();
  });

  it('the subfolders of the element folders have their view (ADR-013 D3)', () => {
    const p = resolveProject(
      readProject([
        {
          path: 'spec/decisions/sicurezza/ADR-001-token.md',
          text: '# ADR 001 - Token\n- **Stato:** accettato\n\n## Decisioni\n\n### D1 - Brevi\n',
        },
        {
          path: 'spec/decisions/sicurezza/accesso/0002-chiavi.md',
          text: '# ADR 002 - Chiavi\n- **Stato:** accettato\n- **Correlato:** [ADR 1](../ADR-001-token.md)\n',
        },
        { path: 'spec/decisions/ADR-003-log.md', text: '# ADR 003 - Log\n- **Stato:** proposto\n' },
        {
          path: 'spec/requirements/area/REQ-1-accesso.md',
          text: '# Requisito 1 - Accesso\n\nVedi [la chiave](../../decisions/sicurezza/accesso/0002-chiavi.md).\n',
        },
      ]),
    );
    expect([...p.elements.keys()]).toEqual([
      'Req-1',
      'ADR-003',
      'ADR-001',
      'ADR-001/D1',
      'ADR-002',
    ]);
    expect(viewIds(p)).toEqual([
      'all',
      'dir:decisions',
      'dir:decisions/sicurezza',
      'dir:decisions/sicurezza/accesso',
      'dir:requirements',
      'dir:requirements/area',
      'ADR-003',
      'ADR-001',
      'ADR-002',
      'Req-1',
    ]);
    expect(nodes(projectView(p, 'dir:decisions')!)).toEqual([
      'ADR-003',
      'ADR-001',
      'ADR-001/D1',
      'ADR-002',
    ]);
    expect(nodes(projectView(p, 'dir:decisions/sicurezza/accesso', { citations: true })!)).toEqual([
      'ADR-002',
      '(Req-1)',
      '(ADR-001)',
    ]);
    // A numbered file in a `design/` folder under the requirements is not an ADR: the top folder counts.
    const notes = resolveProject(
      readProject([
        { path: 'spec/requirements/REQ-1-a.md', text: '# Requisito 1 - A\n' },
        {
          path: 'spec/requirements/design/01-flusso.md',
          text: '# Flusso\n\nVedi [le note](./02-note.md).\n',
        },
        { path: 'spec/requirements/design/02-note.md', text: '# Note\n' },
      ]),
    );
    expect(notes.unresolved).toEqual([]);
    expect(notes.relations).toEqual([]);
    // A number repeated in another subfolder is a duplicate: numbers hold across the whole project.
    const dup = resolveProject(
      readProject([
        { path: 'spec/decisions/a/ADR-001-x.md', text: '# ADR 001 - X\n- **Stato:** accettato\n' },
        { path: 'spec/decisions/b/ADR-001-y.md', text: '# ADR 001 - Y\n- **Stato:** accettato\n' },
      ]),
    );
    expect(dup.warnings.map((w) => w.kind)).toContain('duplicate-adr');
  });

  it('overview: no decisions and no external nodes, relations merged with the count (Requirement 3)', () => {
    const v = view('all');
    expect(nodes(v)).toEqual([
      'Req-1',
      'Req-1.1',
      'Req-1.2',
      'Req-2',
      'Req-3',
      'Req-3.1',
      'ADR-001',
      'ADR-002',
      'PLAN-1',
    ]);
    expect(links(v)).toContain('ADR-002>depends-on>ADR-001 x2 [D1 D2]');
    expect(links(v)).toContain('ADR-001>satisfies>Req-1.1 [D2]');
    expect(links(v)).toContain('PLAN-1>implements>ADR-001 [D2]');
    expect(links(v).filter((l) => l.includes('containment'))).toEqual([
      'Req-1>containment>Req-1.1',
      'Req-1>containment>Req-1.2',
      'Req-3>containment>Req-3.1',
    ]);
    // A decision citing its own ADR would become a link from the node to itself: there is none.
    expect(
      links(view('all', { citations: true })).some((l) => l.startsWith('ADR-001>citation>ADR-001')),
    ).toBe(false);
  });

  it('the overview options exclude types, without adding external nodes (ADR-012 D5)', () => {
    expect(nodes(view('all', { without: ['adr', 'plan'] }))).toEqual([
      'Req-1',
      'Req-1.1',
      'Req-1.2',
      'Req-2',
      'Req-3',
      'Req-3.1',
    ]);
    // The decisions, which are parts, follow their ADR.
    const adrs = view('all', { without: ['requirement', 'plan'] });
    expect(nodes(adrs)).toEqual(['ADR-001', 'ADR-002']);
    expect(links(adrs)).toEqual(['ADR-002>depends-on>ADR-001 x2 [D1 D2]']);
  });
});

describe('citations and filters (Requirement 11)', () => {
  it('citations are hidden by default, with the external nodes linked only by them', () => {
    expect(nodes(view('ADR-001'))).not.toContain('(Req-2)');
    expect(links(view('ADR-001'))).not.toContain('ADR-001/D1>citation>Req-2');
    expect(nodes(view('ADR-001', { citations: true }))).toContain('(Req-2)');
  });

  it('a typed relation hides the citation between the same two nodes (Requirement 9.2)', () => {
    const v = view('doc:requirements.md', { citations: true });
    expect(links(v)).toContain('Req-2>related>Req-1');
    expect(links(v)).not.toContain('Req-2>citation>Req-1');
    expect(links(v)).toContain('Req-3.1>citation>Req-1.1');
  });

  it('hides incoming relations, external nodes or the types not chosen', () => {
    expect(nodes(view('doc:requirements.md', { incoming: false }))).not.toContain('(PLAN-1)');
    expect(nodes(view('ADR-001', { external: false }))).toEqual([
      'ADR-001',
      'ADR-001/D1',
      'ADR-001/D2',
    ]);
    expect(links(view('ADR-001', { relationTypes: ['depends-on'] }))).toEqual([
      'ADR-001>containment>ADR-001/D1',
      'ADR-001>containment>ADR-001/D2',
      'ADR-002>depends-on>ADR-001/D1',
      'ADR-002>depends-on>ADR-001/D2',
    ]);
    const hidden = links(view('ADR-001', { hiddenRelationTypes: ['depends-on'] }));
    expect(hidden).toContain('ADR-001>containment>ADR-001/D1');
    expect(hidden.filter((l) => l.includes('>depends-on>'))).toEqual([]);
  });

  it('element filters mark the nodes without removing them (Requirement 11)', () => {
    const out = (v: View) => v.nodes.filter((n) => n.filteredOut).map((n) => n.id);
    // Without `none` the elements without a recognised priority or status are excluded; ADRs and plans have no
    // priority, so the priority filter does not concern them.
    const v = view('doc:requirements.md', {
      attributes: { priority: ['high', 'medium'] },
      statuses: ['accepted'],
    });
    expect(out(v)).toEqual(['Req-1.1', 'Req-1.2', 'Req-2', 'Req-3', 'PLAN-1']);
    expect(v.nodes).toHaveLength(7);
    // The "not given" value includes them.
    const notSet = view('doc:requirements.md', {
      attributes: { priority: ['high', 'medium', 'none'] },
      statuses: ['accepted', 'none'],
    });
    expect(out(notSet)).toEqual(['Req-1.2']);
  });

  it('in the type and status filter a decision, a part, counts as its ADR (Requirement 11)', () => {
    // Only the view's ADR, its decisions and the external ADR: the external requirements and plan do not count here.
    const adrs = (v: View) =>
      v.nodes
        .filter((n) => n.id.startsWith('ADR-'))
        .map((n) => `${n.id}${n.filteredOut ? ' -' : ''}`);
    expect(adrs(view('ADR-001', { types: ['adr'] }))).toEqual([
      'ADR-001',
      'ADR-001/D1',
      'ADR-001/D2',
      'ADR-002',
    ]);
    expect(adrs(view('ADR-001', { types: ['requirement'] }))).toEqual([
      'ADR-001 -',
      'ADR-001/D1 -',
      'ADR-001/D2 -',
      'ADR-002 -',
    ]);
    // ADR-001 is accepted, ADR-002 superseded: the decisions of ADR-001 follow their ADR.
    expect(adrs(view('ADR-001', { statuses: ['superseded'] }))).toEqual([
      'ADR-001 -',
      'ADR-001/D1 -',
      'ADR-001/D2 -',
      'ADR-002',
    ]);
  });
});

describe('view of an external node', () => {
  it("an external node opens the view of its outermost element, even if the child's file is a discarded duplicate", () => {
    const p = resolveProject(
      readProject([
        { path: 'spec/requirements.md', text: '# Requisiti\n\n## Requisito 3 - Primo\n' },
        {
          path: 'spec/requirements/REQ-3-doppio.md',
          text: '# Requisito 3 - Doppio\n\n## Requisito 3.1 - Figlio\n',
        },
        {
          path: 'spec/adr/ADR-001-x.md',
          text: '# ADR 001 - X\n- **Soddisfa:** Req-3.1\n',
        },
      ]),
    );
    // The requirements/ folder has no view: Req-3.1 sits with Req-3, in requirements.md.
    expect(viewIds(p)).toEqual(['all', 'dir:adr', 'ADR-001', 'Req-3', 'Req-3.1']);
    const external = projectView(p, 'ADR-001')!.nodes.find((n) => n.id === 'Req-3.1')!;
    expect(external.view).toBe('Req-3');
  });
});

describe('citations hidden by typed links (model.md, section 5)', () => {
  const p = resolveProject(
    readProject([
      { path: 'spec/requirements.md', text: '# Requisiti\n\n## Requisito 1 - Uno\n' },
      {
        path: 'spec/adr/ADR-001-x.md',
        text: '# ADR 001 - X\n\n## Decisioni\n\n### D1 - Uno\n- **Correlato:** Req-1\n\n### D2 - Due\nCita Req-1.\n',
      },
    ]),
  );
  const v = (options: ViewOptions) => links(projectView(p, 'Req-1', options)!);

  it('the comparison is between nodes: the citation of D2 is hidden by the relation of D1 on the same node', () => {
    expect(v({ citations: true })).toEqual(['ADR-001>related>Req-1 [D1]']);
  });

  it('a typed link removed by a filter does not hide the citation', () => {
    expect(v({ citations: true, relationTypes: ['citation'] })).toEqual([
      'ADR-001>citation>Req-1 [D2]',
    ]);
  });
});

describe('identifiers of the container views', () => {
  it('a path with spaces is encoded: the layout file separates fields with spaces (ADR-001 D2)', () => {
    const p = resolveProject(
      readProject([
        {
          path: 'spec/decisions/note di progetto/ADR-001-x.md',
          text: '# ADR 001 - X\n- **Stato:** accettato\n',
        },
        { path: 'spec/decisions/ADR-002-y.md', text: '# ADR 002 - Y\n- **Stato:** accettato\n' },
        {
          path: 'spec/requirements.md',
          text: '# Requisiti\n\n## Requisito 1 - A\n\n## Requisito 2 - B\n',
        },
      ]),
    );
    expect(viewIds(p)).toContain('dir:decisions/note%20di%20progetto');
    expect(projectView(p, 'dir:decisions/note%20di%20progetto')!.nodes.map((n) => n.id)).toEqual([
      'ADR-001',
    ]);
    expect(viewIds(p)).toContain('doc:requirements.md');
  });
});

describe('a project waiting for the choice of the format', () => {
  it('has an empty overview, and no other view', () => {
    const p = resolveProject(
      readProject([
        {
          path: 'openspec/specs/auth/spec.md',
          text: '# Auth\n\n## Requirements\n\n### Requirement: Login\nThe system SHALL.\n',
        },
        { path: 'spec/requirements/REQ-1-a.md', text: '# Requisito 1 - A\n' },
      ]),
    );
    expect(p.content.format).toBeUndefined();
    expect(projectView(p, 'all')!.nodes).toEqual([]);
    expect(projectView(p, 'Req-1')).toBeUndefined();
  });
});
