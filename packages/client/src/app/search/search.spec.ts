import { matchedPlaces } from './search';

describe('ricerca (Requisito 11)', () => {
  it("nell'elenco dei file si segnano i file e gli ADR che contengono risultati", () => {
    const m = matchedPlaces([
      {
        id: 'Req-1',
        type: 'requirement',
        header: 'Req-1',
        title: 'A',
        path: 'requirements.md',
        view: 'requirements',
        field: 'id',
      },
      {
        id: 'ADR-004/D2',
        type: 'decision',
        part: 'ADR-004',
        header: 'D2',
        title: 'D',
        path: 'decisions.md',
        view: 'ADR-004',
        field: 'text',
      },
      {
        id: 'ADR-007',
        type: 'adr',
        header: 'ADR-007',
        title: 'E',
        path: 'decisions.md',
        view: 'ADR-007',
        field: 'title',
      },
    ]);
    expect([...m.paths]).toEqual(['requirements.md', 'decisions.md']);
    // Le voci segnate sono gli elementi trovati, e il contenitore di una parte.
    expect([...m.elements]).toEqual(['Req-1', 'ADR-004', 'ADR-007']);
  });
});
