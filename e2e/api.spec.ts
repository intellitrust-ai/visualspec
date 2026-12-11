import { expect, test } from '@playwright/test';
import type {
  DocumentResponse,
  ElementDetail,
  FilesResponse,
  ProjectInfo,
  SearchResponse,
  View,
} from '@visualspec/protocol';
import { TOKEN } from '../playwright.config';

// The server started on spec/ (playwright.config.ts) answers the APIs of ADR-006 D2 with the token cookie.
test.beforeEach(async ({ page }) => {
  await page.goto(`/?token=${TOKEN}`);
});

test('with spec/ as the project the APIs answer read-only', async ({ page }) => {
  const api = async <T>(path: string) => {
    const res = await page.request.get(path);
    expect(res.status(), path).toBe(200);
    return (await res.json()) as T;
  };

  const project = await api<ProjectInfo>('/api/project');
  // The project folder is opened (ADR-001 D1): here a temporary copy of spec/, with the documents inside it.
  expect(project).toMatchObject({
    name: 'visualspec-e2e',
    specRoot: '',
  });

  const files = await api<FilesResponse>('/api/files');
  expect(files.folders.map((f) => f.view)).toEqual([
    'dir:decisions',
    'dir:plans',
    'dir:requirements',
  ]);
  expect(
    files.files.find((f) => f.path.endsWith('ADR-004-diagrammi-con-archyne-incorporato.md')),
  ).toMatchObject({ view: 'ADR-004', element: { id: 'ADR-004', status: 'accepted' } });
  expect(files.files.every((f) => f.warnings.length === 0)).toBe(true);

  const view = await api<View>('/api/view?id=ADR-004');
  expect(view.nodes[0]).toMatchObject({ id: 'ADR-004', external: false });
  expect(view.nodes.some((n) => n.id === 'PLAN-1' && n.external)).toBe(true);

  const doc = await api<DocumentResponse>(
    `/api/document?path=${encodeURIComponent('requirements/model.md')}`,
  );
  expect(doc.diagrams.length).toBeGreaterThan(0);
  expect(doc.html).toContain('class="vs-diagram"');

  const detail = await api<ElementDetail>(`/api/element?id=${encodeURIComponent('ADR-004/D3')}`);
  expect([detail.type, detail.parent]).toEqual(['decision', 'ADR-004']);

  const found = await api<SearchResponse>('/api/search?q=archyne');
  expect(found.results.some((r) => r.id === 'ADR-004')).toBe(true);
});
