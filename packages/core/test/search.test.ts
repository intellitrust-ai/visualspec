import { describe, expect, it } from 'vitest';
import { readProject, resolveProject, search } from '../src';

const project = resolveProject(
  readProject([
    {
      path: 'spec/requirements.md',
      text: '# R\n\n## Requisito 1 - Accesso con credenziali\n\nLe credenziali sono protette.\n\n## Requisito 4 - Ricerca\n\nLa ricerca è testuale, anche negli ADR.\n',
    },
    {
      path: 'spec/adr/ADR-004-diagrammi.md',
      text: '# ADR 004 - Diagrammi\n\n## Decisioni\n1. Si usa archyne per i diagrammi Mermaid.\n2. La città è irrilevante.\n',
    },
  ]),
);
const ids = (q: string) => search(project, q).map((r) => `${r.id}:${r.field}`);

describe('ricerca (Requisito 11)', () => {
  it("prima l'elemento indicato da un identificatore scritto, poi titoli, poi testi", () => {
    // Le parole possono stare in campi diversi: Req-4 ha "4" nell'identificatore e "ADR" nel testo.
    expect(ids('adr 4')).toEqual(['ADR-004:id', 'ADR-004/D1:id', 'ADR-004/D2:id', 'Req-4:text']);
    expect(ids('Requisito 4')).toEqual(['Req-4:id']);
    expect(ids('ricerca')).toEqual(['Req-4:title']);
    expect(ids('credenziali')).toEqual(['Req-1:title']);
    expect(ids('protette')).toEqual(['Req-1:text']);
  });

  it('cerca tutte le parole, senza distinguere maiuscole, minuscole e accenti', () => {
    expect(ids('CITTA irrilevante')).toEqual(['ADR-004/D2:title', 'ADR-004:text']);
    expect(ids('archyne mermaid')).toEqual(['ADR-004/D1:title', 'ADR-004:text']);
    expect(ids('archyne credenziali')).toEqual([]);
    expect(ids('   ')).toEqual([]);
  });

  it('dà la vista e un estratto del testo', () => {
    const [r] = search(project, 'testuale');
    expect(r).toEqual({
      id: 'Req-4',
      kind: 'requirement',
      role: 'requisito',
      header: 'Req-4',
      title: 'Ricerca',
      path: 'spec/requirements.md',
      view: 'requirements',
      field: 'text',
      excerpt: 'La ricerca è testuale, anche negli ADR.',
    });
    expect(search(project, 'adr').length).toBeGreaterThan(1);
    expect(search(project, 'adr', 1)).toHaveLength(1);
  });
});
