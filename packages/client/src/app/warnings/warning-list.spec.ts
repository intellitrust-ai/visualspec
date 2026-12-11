import type { FilesResponse } from '@visualspec/protocol';
import { warningGroups } from './warning-list';

describe('warning list (Requirement 14)', () => {
  it('first the warnings about the project, then those of the files with warnings', () => {
    const w = { kind: 'missing-adrs', format: true, params: {}, path: '' } as const;
    const r = {
      kind: 'unresolved-reference',
      params: { target: 'Req-9' },
      path: 'requirements.md',
      line: 4,
      element: 'Req-1',
    } as const;
    const files: FilesResponse = {
      root: '',
      folders: [],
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
