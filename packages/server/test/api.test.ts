import type { Server } from 'node:http';
import { basename, join } from 'node:path';
import type {
  DocumentResponse,
  ElementDetail,
  FilesResponse,
  FolderListing,
  ProjectInfo,
  SearchResponse,
  View,
} from '@visualspec/protocol';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AppState } from '../src/http/api';
import { startServer } from '../src/http/server';
import { Project } from '../src/project/project';
import { call, tempFolder } from './helpers';

const TOKEN = 'token-api';
let server: Server;
let port: number;
let state: AppState;

const root = tempFolder({
  'spec/requirements.md': `# Requisiti

## Requisito 1 - Accesso
- **Priorità:** alta

Vedi ADR-1 e Req-7.

## Requisito 1.1 - Blocco
`,
  'spec/adr/ADR-001-token.md': `# ADR 001 - Token
- **Stato:** accettato
- **Soddisfa:** Req-1

## Decisioni

### D1 - Brevi

\`\`\`mermaid
graph LR
  A --> B
\`\`\`
`,
  'spec/model.md': '# Modello\n',
  'spec/model/dominio.mermaid': 'graph LR\n',
  'secret.md': '# Outside the spec folder',
});

beforeAll(async () => {
  state = { version: '1.0.0', project: await Project.open(root), cwd: root };
  ({ server, port } = await startServer({ token: TOKEN, publicDir: undefined, state }, 0));
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

const headers = () => ({ cookie: `visualspec-token-${port}=${TOKEN}` });
const get = (path: string) => call(port, path, { headers: headers() });
async function json<T>(path: string, status = 200): Promise<T> {
  const res = await get(path);
  expect([path, res.status]).toEqual([path, status]);
  expect(res.headers['content-type']).toContain('application/json');
  return JSON.parse(res.body) as T;
}
const post = (path: string, body: unknown, extra: Record<string, string> = {}) =>
  call(port, path, {
    method: 'POST',
    headers: { ...headers(), 'content-type': 'application/json', ...extra },
    body: JSON.stringify(body),
  });

describe('read-only API (ADR-006 D2)', () => {
  it('GET /api/project: the open project', async () => {
    const info = await json<ProjectInfo>('/api/project');
    expect(info).toMatchObject({ folder: root, name: basename(root), specRoot: 'spec' });
    expect(info.format).toMatchObject({
      choose: false,
      id: 'architecture-centric',
      source: 'detection',
    });
    expect(info.format!.available.map((f) => f.id)).toEqual(['architecture-centric', 'openspec']);
    // The format description, in a single language: the one asked for, otherwise English (ADR-012 D3).
    expect(info.description?.types.map((t) => t.label)).toEqual([
      'requirement',
      'ADR',
      'decision',
      'plan',
    ]);
    const it = await json<ProjectInfo>('/api/project?lang=it');
    expect(it.description?.statuses.find((s) => s.id === 'implemented')?.label).toBe(
      'implementato',
    );
  });

  it('GET /api/files: the folders with a view, the files with title, view and warnings', async () => {
    const files = await json<FilesResponse>('/api/files');
    expect(files.folders).toEqual([{ path: 'spec/adr', view: 'dir:adr' }]);
    expect(files.files.map((f) => [f.path, f.view ?? null])).toEqual([
      ['spec/adr/ADR-001-token.md', 'ADR-001'],
      ['spec/model.md', null],
      ['spec/model/dominio.mermaid', null],
      ['spec/requirements.md', 'Req-1'],
    ]);
    expect(files.files[3]!.warnings.map((w) => [w.kind, w.params])).toEqual([
      ['unresolved-reference', { target: 'Req-7' }],
    ]);
  });

  it('GET /api/view: the view with the options in the parameters', async () => {
    const view = await json<View>('/api/view?id=Req-1');
    expect(view.nodes.map((n) => n.id)).toEqual(['Req-1', 'Req-1.1', 'ADR-001']);
    const filtered = await json<View>('/api/view?id=Req-1&external=0&types=adr,decision');
    expect(filtered.nodes.map((n) => [n.id, !!n.filteredOut])).toEqual([
      ['Req-1', true],
      ['Req-1.1', true],
    ]);
    const cited = await json<View>('/api/view?id=ADR-001&citations=1');
    expect(cited.links.map((l) => l.key)).toContain('ADR-001>satisfies>Req-1');
    await json('/api/view?id=ADR-999', 404);
  });

  it('GET /api/document: HTML with references and diagrams', async () => {
    const doc = await json<DocumentResponse>('/api/document?path=spec/adr/ADR-001-token.md');
    expect(doc.html).toContain('data-element="ADR-001/D1"');
    expect(doc.html).toContain('data-diagram="0"');
    expect(doc.diagrams).toEqual([{ index: 0, code: 'graph LR\n  A --> B\n' }]);
    expect(
      (await json<DocumentResponse>('/api/document?path=spec/requirements.md')).html,
    ).toContain('class="vs-ref vs-unresolved" data-ref="Req-7"');
  });

  it('GET /api/element: the detail, of a decision too', async () => {
    const req = await json<ElementDetail>('/api/element?id=Req-1');
    expect(req.incoming.map((r) => `${r.element.id}>${r.type}`)).toEqual(['ADR-001>satisfies']);
    expect(req.unresolved.map((u) => u.target)).toEqual(['Req-7']);
    const d = await json<ElementDetail>(`/api/element?id=${encodeURIComponent('ADR-001/D1')}`);
    expect([d.type, d.parent]).toEqual(['decision', 'ADR-001']);
    // The attribute filters, one per parameter.
    const high = await json<View>('/api/view?id=Req-1&attribute.priority=high');
    expect(high.nodes.filter((n) => n.filteredOut).map((n) => n.id)).not.toContain('ADR-001');
    await json('/api/element?id=Req-99', 404);
  });

  it('GET /api/search', async () => {
    const res = await json<SearchResponse>('/api/search?q=token');
    expect(res.results.map((r) => r.id)).toEqual(['ADR-001']);
    expect((await json<SearchResponse>('/api/search?q=')).results).toEqual([]);
  });

  it('an unknown request or one with a method not allowed', async () => {
    await json('/api/nulla', 404);
    expect((await call(port, '/api/files', { method: 'POST', headers: headers() })).status).toBe(
      405,
    );
  });
});

describe('API security (ADR-002 D3)', () => {
  it('serves only the documents recognised in the spec folder', async () => {
    for (const path of [
      'secret.md',
      'spec/../secret.md',
      '../secret.md',
      '/etc/passwd',
      'spec/model/dominio.mermaid',
      'spec/manca.md',
      root + '/secret.md',
    ]) {
      await json(`/api/document?path=${encodeURIComponent(path)}`, 404);
    }
  });

  it('without token, with foreign Host or Origin the API refuses', async () => {
    expect((await call(port, '/api/files')).status).toBe(403);
    expect(
      (await call(port, '/api/files', { headers: { ...headers(), host: `evil.example:${port}` } }))
        .status,
    ).toBe(403);
    const res = await post('/api/project', { folder: root }, { origin: 'http://evil.example' });
    expect(res.status).toBe(403);
  });

  it('POST /api/project accepts only JSON', async () => {
    const res = await call(port, '/api/project', {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'text/plain' },
      body: JSON.stringify({ folder: root }),
    });
    expect(res.status).toBe(400);
  });
});

describe('project and folder picker (ADR-002 D2; Requirement 7)', () => {
  it('GET /api/folders: the subfolders, by default those of the project', async () => {
    const listing = await json<FolderListing>('/api/folders');
    expect(listing).toMatchObject({ path: root, folders: ['spec'], hasSpec: true });
    const spec = await json<FolderListing>(
      `/api/folders?path=${encodeURIComponent(join(root, 'spec'))}`,
    );
    expect(spec.folders).toEqual(['adr', 'model']);
    expect(await json(`/api/folders?path=${encodeURIComponent(join(root, 'manca'))}`, 404)).toEqual(
      {
        error: 'not-a-folder',
      },
    );
  });

  it('closes the project and opens another', async () => {
    const other = tempFolder({ 'requirements.md': '# Requisiti\n\n## Requisito 5 - Altro\n' });
    try {
      const closed = await call(port, '/api/project', { method: 'DELETE', headers: headers() });
      expect(JSON.parse(closed.body)).toEqual({ folder: null });
      await json('/api/files', 409);

      const missing = await post('/api/project', { folder: join(other, 'manca') });
      expect(missing.status).toBe(400);
      // A code that the client says in its language (Requirement 18).
      expect(JSON.parse(missing.body)).toEqual({ error: 'not-a-folder' });
      const opened = await post('/api/project', { folder: other });
      expect(JSON.parse(opened.body)).toMatchObject({ folder: other, specRoot: '' });
      const view = await json<View>('/api/view?id=Req-5');
      expect(view.nodes.map((n) => n.id)).toEqual(['Req-5']);
    } finally {
      state.project = await Project.open(root);
    }
  });

  it('the last folder chosen counts, even if the previous one finishes opening later', async () => {
    const a = tempFolder({ 'requirements.md': '# Requisiti\n\n## Requisito 1 - A\n' });
    const b = tempFolder({ 'requirements.md': '# Requisiti\n\n## Requisito 2 - B\n' });
    const real = Project.open.bind(Project);
    let releaseA!: () => void;
    const slowA = new Promise<void>((ok) => (releaseA = ok));
    const spy = vi.spyOn(Project, 'open').mockImplementation(async (folder: string) => {
      if (folder === a) await slowA;
      return real(folder);
    });
    try {
      const first = post('/api/project', { folder: a });
      await new Promise((ok) => setTimeout(ok, 20)); // the request for A has arrived
      expect((await post('/api/project', { folder: b })).status).toBe(200);
      releaseA();
      const late = await first;
      expect(late.status).toBe(409);
      expect(JSON.parse(late.body)).toEqual({ error: 'opening-cancelled' });
      expect(late.headers['content-type']).toContain('application/json');
      expect((await json<ProjectInfo>('/api/project')).folder).toBe(b);
    } finally {
      spy.mockRestore();
      state.project = await Project.open(root);
    }
  });
});

describe('internal errors', () => {
  it('the API answers in JSON even for an internal error', async () => {
    const saved = state.project;
    state.project = {
      get resolved(): never {
        throw new Error('guasto');
      },
    } as unknown as Project;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await get('/api/files');
      expect(res.status).toBe(500);
      expect(res.headers['content-type']).toContain('application/json');
      expect(JSON.parse(res.body)).toEqual({ error: 'Internal error' });
    } finally {
      error.mockRestore();
      state.project = saved;
    }
  });
});
