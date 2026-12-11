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

describe('search (Requirement 11)', () => {
  it('first the element named by a written identifier, then titles, then texts', () => {
    // The words can be in different fields: Req-4 has "4" in the identifier and "ADR" in the text.
    expect(ids('adr 4')).toEqual(['ADR-004:id', 'ADR-004/D1:id', 'ADR-004/D2:id', 'Req-4:text']);
    expect(ids('Requisito 4')).toEqual(['Req-4:id']);
    expect(ids('ricerca')).toEqual(['Req-4:title']);
    expect(ids('credenziali')).toEqual(['Req-1:title']);
    expect(ids('protette')).toEqual(['Req-1:text']);
  });

  it('searches all the words, regardless of case and accents', () => {
    expect(ids('CITTA irrilevante')).toEqual(['ADR-004/D2:title', 'ADR-004:text']);
    expect(ids('archyne mermaid')).toEqual(['ADR-004/D1:title', 'ADR-004:text']);
    expect(ids('archyne credenziali')).toEqual([]);
    expect(ids('   ')).toEqual([]);
  });

  it('gives the view and an excerpt of the text', () => {
    const [r] = search(project, 'testuale');
    expect(r).toEqual({
      id: 'Req-4',
      type: 'requirement',
      header: 'Req-4',
      title: 'Ricerca',
      path: 'spec/requirements.md',
      view: 'Req-4',
      field: 'text',
      excerpt: 'La ricerca è testuale, anche negli ADR.',
    });
    expect(search(project, 'adr').length).toBeGreaterThan(1);
    expect(search(project, 'adr', 1)).toHaveLength(1);
  });
});
