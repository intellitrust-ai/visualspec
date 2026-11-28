import type { FilesResponse } from '@visualspec/protocol';
import { warningGroups } from './warning-list';

describe('elenco degli avvisi (Requisito 14)', () => {
  it('prima gli avvisi sul progetto, poi quelli dei file con avvisi', () => {
    const w = { kind: 'adr-mancanti', format: true, params: {}, path: '' } as const;
    const r = {
      kind: 'riferimento-non-risolto',
      params: { target: 'Req-9' },
      path: 'requirements.md',
      line: 4,
      element: 'Req-1',
    } as const;
    const files: FilesResponse = {
      views: [],
      collections: {},
      root: '',
      relationTypes: [],
      layoutOrphans: 0,
      warnings: [w],
      files: [
        { path: 'model.md', kind: 'markdown', warnings: [] },
        { path: 'requirements.md', kind: 'document', warnings: [r] },
      ],
    };
    expect(warningGroups(files)).toEqual([
      { path: '', warnings: [w] },
      { path: 'requirements.md', warnings: [r] },
    ]);
  });
});
