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
      `${l.key}${l.count > 1 ? ` x${l.count}` : ''}${l.decisions ? ` [${l.decisions.join(' ')}]` : ''}${l.descendants ? ` +${l.descendants}` : ''}`,
  );

describe('viste (model.md, sezione 5)', () => {
  it('ogni nodo ha ruolo, tipo del formato e intestazione; ogni collegamento il suo ruolo (ADR-013 D2)', () => {
    const v = view('ADR-001', { citations: true });
    expect(
      v.nodes.map((n) => [n.id, n.role, n.formatType.id, n.formatType.label.en, n.header]),
    ).toEqual([
      ['ADR-001', 'registro', 'adr', 'ADR', 'ADR-001'],
      ['ADR-001/D1', 'decisione', 'decisione', 'Decision', 'D1'],
      ['ADR-001/D2', 'decisione', 'decisione', 'Decision', 'D2'],
      ['Req-1', 'requisito', 'requisito', 'Requirement', 'Req-1'],
      ['Req-1.1', 'requisito', 'requisito', 'Requirement', 'Req-1.1'],
      ['Req-2', 'requisito', 'requisito', 'Requirement', 'Req-2'],
      ['ADR-002', 'registro', 'adr', 'ADR', 'ADR-002'],
      ['PLAN-1', 'cambiamento', 'piano', 'Plan', 'PLAN-1'],
    ]);
    expect(Object.fromEntries(v.links.map((l) => [l.key, l.role]))).toEqual({
      'ADR-001>soddisfa>Req-1': 'soddisfa',
      'ADR-001>contenimento>ADR-001/D1': 'contenimento',
      'ADR-001>contenimento>ADR-001/D2': 'contenimento',
      'ADR-001/D1>citazione>Req-2': 'citazione',
      'ADR-001/D1>citazione>ADR-001/D2': 'citazione',
      'ADR-001/D2>soddisfa>Req-1.1': 'soddisfa',
      'ADR-002>presuppone>ADR-001/D1': 'presuppone',
      'ADR-002>presuppone>ADR-001/D2': 'presuppone',
      'PLAN-1>realizza>ADR-001/D2': 'realizza',
    });
  });

  it('elenca le viste del progetto', () => {
    expect(viewIds(project)).toEqual([
      'all',
      'requirements',
      'decisions',
      'plans',
      'Req-3',
      'ADR-001',
      'ADR-002',
      'PLAN-1',
    ]);
    expect(projectView(project, 'Req-1')).toBeUndefined(); // Req-1 è nel file unico, non in un file suo
    expect(projectView(project, 'ADR-009')).toBeUndefined();
    expect(projectView(project, 'ADR-001/D1')).toBeUndefined();
  });

  it('vista dei requisiti: tutti i requisiti, la gerarchia e i nodi esterni in ingresso (Requisito 4.2)', () => {
    const v = view('requirements');
    expect(nodes(v)).toEqual([
      'Req-1',
      'Req-1.1',
      'Req-1.2',
      'Req-2',
      'Req-3',
      'Req-3.1',
      '(ADR-001)',
      '(PLAN-1)',
    ]);
    expect(links(v)).toEqual([
      'Req-1>contenimento>Req-1.1',
      'Req-1>contenimento>Req-1.2',
      'Req-3>contenimento>Req-3.1',
      'Req-2>correlato>Req-1',
      'Req-3>presuppone>Req-2',
      'ADR-001>soddisfa>Req-1',
      'ADR-001>soddisfa>Req-1.1 [ADR-001/D2]',
      // Verso requisiti interni `Req-1.*` non si raccoglie: ognuno mostra la relazione in ingresso (Requisito 9.2).
      'PLAN-1>realizza>Req-1',
      'PLAN-1>realizza>Req-1.1',
      'PLAN-1>realizza>Req-1.2',
      'PLAN-1>realizza>Req-3',
    ]);
    const req1 = v.nodes[0]!;
    expect(req1).toEqual({
      id: 'Req-1',
      role: 'requisito',
      formatType: { id: 'requisito', label: { it: 'Requisito', en: 'Requirement' } },
      header: 'Req-1',
      title: 'Accesso',
      status: 'accettato',
      priority: 'alta',
      external: false,
      view: 'requirements',
    });
    expect(v.nodes.find((n) => n.id === 'Req-3')!.view).toBe('Req-3');
  });

  it('vista di un file di requisito: il requisito principale, i figli e gli esterni', () => {
    expect(nodes(view('Req-3'))).toEqual(['Req-3', 'Req-3.1', '(Req-2)', '(PLAN-1)']);
    expect(links(view('Req-3'))).toEqual([
      'Req-3>contenimento>Req-3.1',
      'Req-3>presuppone>Req-2',
      'PLAN-1>realizza>Req-3',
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
      'ADR-001>contenimento>ADR-001/D1',
      'ADR-001>contenimento>ADR-001/D2',
      'ADR-001>soddisfa>Req-1',
      'ADR-001/D1>citazione>Req-2',
      'ADR-001/D1>citazione>ADR-001/D2',
      'ADR-001/D2>soddisfa>Req-1.1',
      'ADR-002>presuppone>ADR-001/D1',
      'ADR-002>presuppone>ADR-001/D2',
      'PLAN-1>realizza>ADR-001/D2',
    ]);
    expect(v.nodes[0]).toMatchObject({ decisions: 2, status: 'accettato' });
    expect(v.nodes.find((n) => n.id === 'ADR-002')).toMatchObject({
      superseded: true,
      external: true,
    });
  });

  it('vista di un piano: `Req-N.*` raccolto sul nodo di Req-N, le decisioni sul nodo del loro ADR (Requisito 4.4)', () => {
    const v = view('PLAN-1');
    expect(nodes(v)).toEqual(['PLAN-1', '(Req-1)', '(Req-3)', '(ADR-001)']);
    expect(links(v)).toEqual([
      'PLAN-1>realizza>Req-1 x3 +2',
      'PLAN-1>realizza>ADR-001 [ADR-001/D2]',
      'PLAN-1>realizza>Req-3',
    ]);
  });

  it('vista delle decisioni: tutti gli ADR con le loro decisioni, requisiti e piani esterni (Requisito 4.1)', () => {
    const v = view('decisions');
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
      'ADR-001>contenimento>ADR-001/D1',
      'ADR-001>contenimento>ADR-001/D2',
      'ADR-001>soddisfa>Req-1',
      'ADR-001/D2>soddisfa>Req-1.1',
      'ADR-002>presuppone>ADR-001/D1',
      'ADR-002>presuppone>ADR-001/D2',
      'PLAN-1>realizza>ADR-001/D2',
    ]);
  });

  it('vista dei piani: tutti i piani, con ciò che realizzano come nodi esterni (Requisito 4.4)', () => {
    const v = view('plans');
    expect(nodes(v)).toEqual(['PLAN-1', '(Req-1)', '(Req-3)', '(ADR-001)']);
    expect(links(v)).toEqual([
      'PLAN-1>realizza>Req-1 x3 +2',
      'PLAN-1>realizza>ADR-001 [ADR-001/D2]',
      'PLAN-1>realizza>Req-3',
    ]);
  });

  it('le viste di raccolta esistono solo se il progetto ha elementi di quel tipo', () => {
    const p = resolveProject(
      readProject([{ path: 'spec/requirements.md', text: '# Requisiti\n\n## Requisito 1 - A\n' }]),
    );
    expect(viewIds(p)).toEqual(['all', 'requirements']);
    expect(projectView(p, 'decisions')).toBeUndefined();
    expect(projectView(p, 'plans')).toBeUndefined();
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
    expect(links(v)).toContain('ADR-002>presuppone>ADR-001 x2 [ADR-001/D1 ADR-001/D2]');
    expect(links(v)).toContain('ADR-001>soddisfa>Req-1.1 [ADR-001/D2]');
    expect(links(v)).toContain('PLAN-1>realizza>ADR-001 [ADR-001/D2]');
    expect(links(v).filter((l) => l.includes('contenimento'))).toEqual([
      'Req-1>contenimento>Req-1.1',
      'Req-1>contenimento>Req-1.2',
      'Req-3>contenimento>Req-3.1',
    ]);
    // Una decisione che cita il proprio ADR diventerebbe un collegamento del nodo con se stesso: non c'è.
    expect(
      links(view('all', { citations: true })).some((l) =>
        l.startsWith('ADR-001>citazione>ADR-001'),
      ),
    ).toBe(false);
  });

  it("le opzioni della vista d'insieme escludono ruoli, senza aggiungere nodi esterni (ADR-015 D4)", () => {
    expect(nodes(view('all', { without: ['registro', 'cambiamento'] }))).toEqual([
      'Req-1',
      'Req-1.1',
      'Req-1.2',
      'Req-2',
      'Req-3',
      'Req-3.1',
    ]);
    // Le decisioni seguono il loro registro.
    const adrs = view('all', { without: ['requisito', 'cambiamento'] });
    expect(nodes(adrs)).toEqual(['ADR-001', 'ADR-002']);
    expect(links(adrs)).toEqual(['ADR-002>presuppone>ADR-001 x2 [ADR-001/D1 ADR-001/D2]']);
  });
});

describe('citazioni e filtri (Requisito 11)', () => {
  it('le citazioni sono nascoste per impostazione predefinita, con i nodi esterni collegati solo da loro', () => {
    expect(nodes(view('ADR-001'))).not.toContain('(Req-2)');
    expect(links(view('ADR-001'))).not.toContain('ADR-001/D1>citazione>Req-2');
    expect(nodes(view('ADR-001', { citations: true }))).toContain('(Req-2)');
  });

  it('una relazione tipizzata nasconde la citazione tra gli stessi due nodi (Requisito 9.2)', () => {
    const v = view('requirements', { citations: true });
    expect(links(v)).toContain('Req-2>correlato>Req-1');
    expect(links(v)).not.toContain('Req-2>citazione>Req-1');
    expect(links(v)).toContain('Req-3.1>citazione>Req-1.1');
  });

  it('nasconde le relazioni in ingresso, i nodi esterni o i tipi non scelti', () => {
    expect(nodes(view('requirements', { incoming: false }))).not.toContain('(PLAN-1)');
    expect(nodes(view('ADR-001', { external: false }))).toEqual([
      'ADR-001',
      'ADR-001/D1',
      'ADR-001/D2',
    ]);
    expect(links(view('ADR-001', { relationTypes: ['presuppone'] }))).toEqual([
      'ADR-001>contenimento>ADR-001/D1',
      'ADR-001>contenimento>ADR-001/D2',
      'ADR-002>presuppone>ADR-001/D1',
      'ADR-002>presuppone>ADR-001/D2',
    ]);
    const hidden = links(view('ADR-001', { hiddenRelationTypes: ['presuppone'] }));
    expect(hidden).toContain('ADR-001>contenimento>ADR-001/D1');
    expect(hidden.filter((l) => l.includes('>presuppone>'))).toEqual([]);
  });

  it('i filtri sugli elementi marcano i nodi senza toglierli (Requisito 11)', () => {
    const out = (v: View) => v.nodes.filter((n) => n.filteredOut).map((n) => n.id);
    // Senza `nessuna` e `nessuno` sono esclusi gli elementi senza priorità o senza stato riconosciuti;
    // gli ADR e i piani non hanno priorità, quindi il filtro per priorità non li riguarda.
    const v = view('requirements', { priorities: ['alta', 'media'], statuses: ['accettato'] });
    expect(out(v)).toEqual(['Req-1.1', 'Req-1.2', 'Req-2', 'Req-3', 'Req-3.1', 'PLAN-1']);
    expect(v.nodes).toHaveLength(8);
    // Il valore "non indicato" li comprende.
    const notSet = view('requirements', {
      priorities: ['alta', 'media', 'nessuna'],
      statuses: ['accettato', 'nessuno'],
    });
    expect(out(notSet)).toEqual(['Req-1.2']);
  });

  it('nel filtro per tipo, che è il ruolo, e per stato una decisione vale come il suo ADR (Requisito 11)', () => {
    // Solo l'ADR della vista, le sue decisioni e l'ADR esterno: i requisiti e il piano esterni non contano qui.
    const adrs = (v: View) =>
      v.nodes
        .filter((n) => n.id.startsWith('ADR-'))
        .map((n) => `${n.id}${n.filteredOut ? ' -' : ''}`);
    expect(adrs(view('ADR-001', { kinds: ['registro'] }))).toEqual([
      'ADR-001',
      'ADR-001/D1',
      'ADR-001/D2',
      'ADR-002',
    ]);
    expect(adrs(view('ADR-001', { kinds: ['requisito'] }))).toEqual([
      'ADR-001 -',
      'ADR-001/D1 -',
      'ADR-001/D2 -',
      'ADR-002 -',
    ]);
    // ADR-001 è accettato, ADR-002 superato: le decisioni di ADR-001 seguono il loro ADR.
    expect(adrs(view('ADR-001', { statuses: ['superato'] }))).toEqual([
      'ADR-001 -',
      'ADR-001/D1 -',
      'ADR-001/D2 -',
      'ADR-002',
    ]);
  });
});

describe('vista di un nodo esterno', () => {
  it('un file di requisito il cui Req-N è un duplicato scartato non ha una vista propria', () => {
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
    expect(viewIds(p)).toEqual(['all', 'requirements', 'decisions', 'ADR-001']);
    expect(projectView(p, 'Req-3')).toBeUndefined();
    const external = projectView(p, 'ADR-001')!.nodes.find((n) => n.id === 'Req-3.1')!;
    expect(external.view).toBe('requirements');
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
  const v = (options: ViewOptions) => links(projectView(p, 'requirements', options)!);

  it('il confronto è tra i nodi: la citazione di D2 è nascosta dalla relazione di D1 sullo stesso nodo', () => {
    expect(v({ citations: true })).toEqual(['ADR-001>correlato>Req-1 [ADR-001/D1]']);
  });

  it('un collegamento tipizzato tolto da un filtro non nasconde la citazione', () => {
    expect(v({ citations: true, relationTypes: ['citazione'] })).toEqual([
      'ADR-001>citazione>Req-1 [ADR-001/D2]',
    ]);
  });
});
