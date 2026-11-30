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

describe('viste (model.md, sezione 5)', () => {
  it('ogni nodo ha tipo, parte e intestazione; ogni collegamento la sua specie (ADR-012 D2, ADR-013 D2)', () => {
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

  it('elenca le viste dei contenitori: la vista d’insieme, le cartelle, i documenti e i loro elementi (ADR-012 D5)', () => {
    expect(viewIds(project)).toEqual([
      'all',
      'dir:adr',
      'dir:plans',
      'dir:requirements',
      'ADR-001',
      'ADR-002',
      'PLAN-1',
      // requirements.md ha più elementi principali: ha la sua vista, e i suoi elementi si elencano sotto.
      'doc:requirements.md',
      'Req-1',
      'Req-2',
      'Req-3',
    ]);
    // Ogni elemento ha la sua vista, con ciò che contiene; una parte no, esiste solo nel suo contenitore.
    expect(nodes(view('Req-1', { external: false }))).toEqual(['Req-1', 'Req-1.1', 'Req-1.2']);
    expect(projectView(project, 'ADR-009')).toBeUndefined();
    expect(projectView(project, 'ADR-001/D1')).toBeUndefined();
    expect(projectView(project, 'dir:assente')).toBeUndefined();
  });

  it('vista di un documento con più elementi: tutti i suoi elementi, con la gerarchia e i nodi esterni (Requisito 4.2)', () => {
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
      // Verso requisiti interni `Req-1.*` non si raccoglie: ognuno mostra la relazione in ingresso (Requisito 9.2).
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

  it('vista di una cartella: gli elementi dei suoi documenti, con i nodi esterni (Requisito 4.2)', () => {
    expect(nodes(view('dir:requirements'))).toEqual(['Req-3', 'Req-3.1', '(Req-2)', '(PLAN-1)']);
  });

  it('vista di un file di requisito: il requisito principale, i figli e gli esterni', () => {
    expect(nodes(view('Req-3'))).toEqual(['Req-3', 'Req-3.1', '(Req-2)', '(PLAN-1)']);
    expect(links(view('Req-3'))).toEqual([
      'Req-3>containment>Req-3.1',
      'Req-3>depends-on>Req-2',
      'PLAN-1>implements>Req-3',
    ]);
  });

  it("vista di un ADR: l'ADR, le decisioni contenute e gli esterni come nodo unico (Requisito 4.1)", () => {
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

  it('vista di un piano: `Req-N.*` raccolto sul nodo di Req-N, le decisioni sul nodo del loro ADR (Requisito 4.4)', () => {
    const v = view('PLAN-1');
    expect(nodes(v)).toEqual(['PLAN-1', '(Req-1)', '(Req-3)', '(ADR-001)']);
    expect(links(v)).toEqual([
      'PLAN-1>implements>Req-1 x3 +2',
      'PLAN-1>implements>ADR-001 [D2]',
      'PLAN-1>implements>Req-3',
    ]);
  });

  it('vista della cartella degli ADR: tutti gli ADR con le loro decisioni, requisiti e piani esterni (Requisito 4.2)', () => {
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

  it('vista della cartella dei piani: tutti i piani, con ciò che realizzano come nodi esterni (Requisito 4.4)', () => {
    const v = view('dir:plans');
    expect(nodes(v)).toEqual(['PLAN-1', '(Req-1)', '(Req-3)', '(ADR-001)']);
    expect(links(v)).toEqual([
      'PLAN-1>implements>Req-1 x3 +2',
      'PLAN-1>implements>ADR-001 [D2]',
      'PLAN-1>implements>Req-3',
    ]);
  });

  it('un documento con un solo elemento apre la vista dell’elemento; una cartella senza elementi non ha vista', () => {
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

  it('le sottocartelle delle cartelle degli elementi hanno la loro vista (ADR-013 D3)', () => {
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
    // Un file numerato in una cartella `design/` sotto i requisiti non è un ADR: conta la cartella in cima.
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
    // Un numero ripetuto in un'altra sottocartella è un duplicato: i numeri valgono nell'intero progetto.
    const dup = resolveProject(
      readProject([
        { path: 'spec/decisions/a/ADR-001-x.md', text: '# ADR 001 - X\n- **Stato:** accettato\n' },
        { path: 'spec/decisions/b/ADR-001-y.md', text: '# ADR 001 - Y\n- **Stato:** accettato\n' },
      ]),
    );
    expect(dup.warnings.map((w) => w.kind)).toContain('adr-duplicato');
  });

  it("vista d'insieme: nessuna decisione e nessun nodo esterno, relazioni unite con il numero (Requisito 3)", () => {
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
    // Una decisione che cita il proprio ADR diventerebbe un collegamento del nodo con se stesso: non c'è.
    expect(
      links(view('all', { citations: true })).some((l) => l.startsWith('ADR-001>citation>ADR-001')),
    ).toBe(false);
  });

  it("le opzioni della vista d'insieme escludono tipi, senza aggiungere nodi esterni (ADR-012 D5)", () => {
    expect(nodes(view('all', { without: ['adr', 'plan'] }))).toEqual([
      'Req-1',
      'Req-1.1',
      'Req-1.2',
      'Req-2',
      'Req-3',
      'Req-3.1',
    ]);
    // Le decisioni, parti, seguono il loro ADR.
    const adrs = view('all', { without: ['requirement', 'plan'] });
    expect(nodes(adrs)).toEqual(['ADR-001', 'ADR-002']);
    expect(links(adrs)).toEqual(['ADR-002>depends-on>ADR-001 x2 [D1 D2]']);
  });
});

describe('citazioni e filtri (Requisito 11)', () => {
  it('le citazioni sono nascoste per impostazione predefinita, con i nodi esterni collegati solo da loro', () => {
    expect(nodes(view('ADR-001'))).not.toContain('(Req-2)');
    expect(links(view('ADR-001'))).not.toContain('ADR-001/D1>citation>Req-2');
    expect(nodes(view('ADR-001', { citations: true }))).toContain('(Req-2)');
  });

  it('una relazione tipizzata nasconde la citazione tra gli stessi due nodi (Requisito 9.2)', () => {
    const v = view('doc:requirements.md', { citations: true });
    expect(links(v)).toContain('Req-2>related>Req-1');
    expect(links(v)).not.toContain('Req-2>citation>Req-1');
    expect(links(v)).toContain('Req-3.1>citation>Req-1.1');
  });

  it('nasconde le relazioni in ingresso, i nodi esterni o i tipi non scelti', () => {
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

  it('i filtri sugli elementi marcano i nodi senza toglierli (Requisito 11)', () => {
    const out = (v: View) => v.nodes.filter((n) => n.filteredOut).map((n) => n.id);
    // Senza `none` sono esclusi gli elementi senza priorità o senza stato riconosciuti; gli ADR e i piani non hanno
    // priorità, quindi il filtro per priorità non li riguarda.
    const v = view('doc:requirements.md', {
      attributes: { priority: ['high', 'medium'] },
      statuses: ['accepted'],
    });
    expect(out(v)).toEqual(['Req-1.1', 'Req-1.2', 'Req-2', 'Req-3', 'PLAN-1']);
    expect(v.nodes).toHaveLength(7);
    // Il valore "non indicato" li comprende.
    const notSet = view('doc:requirements.md', {
      attributes: { priority: ['high', 'medium', 'none'] },
      statuses: ['accepted', 'none'],
    });
    expect(out(notSet)).toEqual(['Req-1.2']);
  });

  it('nel filtro per tipo e per stato una decisione, parte, vale come il suo ADR (Requisito 11)', () => {
    // Solo l'ADR della vista, le sue decisioni e l'ADR esterno: i requisiti e il piano esterni non contano qui.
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
    // ADR-001 è accettato, ADR-002 superato: le decisioni di ADR-001 seguono il loro ADR.
    expect(adrs(view('ADR-001', { statuses: ['superseded'] }))).toEqual([
      'ADR-001 -',
      'ADR-001/D1 -',
      'ADR-001/D2 -',
      'ADR-002',
    ]);
  });
});

describe('vista di un nodo esterno', () => {
  it('un nodo esterno apre la vista del suo elemento più esterno, anche se il file del figlio è un duplicato scartato', () => {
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
    // La cartella requirements/ non ha una vista: Req-3.1 sta con Req-3, in requirements.md.
    expect(viewIds(p)).toEqual(['all', 'dir:adr', 'ADR-001', 'Req-3', 'Req-3.1']);
    const external = projectView(p, 'ADR-001')!.nodes.find((n) => n.id === 'Req-3.1')!;
    expect(external.view).toBe('Req-3');
  });
});

describe('citazioni nascoste dai collegamenti tipizzati (model.md, sezione 5)', () => {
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

  it('il confronto è tra i nodi: la citazione di D2 è nascosta dalla relazione di D1 sullo stesso nodo', () => {
    expect(v({ citations: true })).toEqual(['ADR-001>related>Req-1 [D1]']);
  });

  it('un collegamento tipizzato tolto da un filtro non nasconde la citazione', () => {
    expect(v({ citations: true, relationTypes: ['citation'] })).toEqual([
      'ADR-001>citation>Req-1 [D2]',
    ]);
  });
});

describe('identificatori delle viste dei contenitori', () => {
  it('un percorso con spazi è codificato: il file di layout separa i campi con gli spazi (ADR-001 D2)', () => {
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

describe('un progetto che aspetta la scelta del formato', () => {
  it("ha la vista d'insieme vuota, e nessun'altra vista", () => {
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
