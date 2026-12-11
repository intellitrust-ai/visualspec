import { matchedPlaces } from './search';

describe('search (Requirement 11)', () => {
  it('in the file list the files and elements that contain results are marked', () => {
    const m = matchedPlaces([
      {
        id: 'Req-1.2',
        type: 'requirement',
        header: 'Req-1.2',
        title: 'A',
        path: 'requirements.md',
        view: 'Req-1',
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
    // The marked entries are the views of the results: the outermost element, for a child or a part.
    expect([...m.elements]).toEqual(['Req-1', 'ADR-004', 'ADR-007']);
  });
});
