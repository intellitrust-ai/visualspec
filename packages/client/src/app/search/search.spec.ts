import { matchedPlaces } from './search';

describe('ricerca (Requisito 11)', () => {
  it("nell'elenco dei file si segnano i file e gli ADR che contengono risultati", () => {
    const m = matchedPlaces([
      {
        id: 'Req-1',
        kind: 'requirement',
        role: 'requisito',
        header: 'Req-1',
        title: 'A',
        path: 'requirements.md',
        view: 'requirements',
        field: 'id',
      },
      {
        id: 'ADR-004/D2',
        kind: 'decision',
        role: 'decisione',
        header: 'D2',
        title: 'D',
        path: 'decisions.md',
        view: 'ADR-004',
        field: 'text',
      },
      {
        id: 'ADR-007',
        kind: 'adr',
        role: 'registro',
        header: 'ADR-007',
        title: 'E',
        path: 'decisions.md',
        view: 'ADR-007',
        field: 'title',
      },
    ]);
    expect([...m.paths]).toEqual(['requirements.md', 'decisions.md']);
    expect([...m.adrs]).toEqual(['ADR-004', 'ADR-007']);
  });
});
