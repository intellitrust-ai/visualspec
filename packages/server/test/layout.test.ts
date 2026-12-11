import { readFileSync, existsSync, symlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import type { FilesResponse, LayoutResponse, OrphansResponse, View } from '@visualspec/protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppState } from '../src/http/api';
import { startServer } from '../src/http/server';
import { LayoutUnreadableError, Project } from '../src/project/project';
import { call, tempFolder } from './helpers';

const TOKEN = 'token-layout';
let server: Server;
let port: number;
let state: AppState;

const root = tempFolder({
  'spec/requirements.md': '# R\n\n## Requisito 1 - A\n\n## Requisito 1.1 - B\n',
  'visualspec.layout': [
    '%% visualspec:layout v1',
    '%% Req-1 node Req-1 {"x":10,"y":20}',
    '%% Req-1 node Req-1 {"x":99,"y":99}',
    '%% Req-9 node Req-9 {"x":0,"y":0}',
    'scritta a mano',
    '',
  ].join('\n'),
});
const layoutFile = join(root, 'visualspec.layout');

beforeAll(async () => {
  state = { version: '1.0.0', project: await Project.open(root), cwd: root };
  ({ server, port } = await startServer({ token: TOKEN, publicDir: undefined, state }, 0));
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

const headers = () => ({ cookie: `visualspec-token-${port}=${TOKEN}` });
const get = async <T>(path: string) =>
  JSON.parse((await call(port, path, { headers: headers() })).body) as T;
const send = (method: string, path: string, body?: unknown) =>
  call(port, path, {
    method,
    headers: { ...headers(), 'content-type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

describe('saved layout (ADR-001; ADR-007 D2)', () => {
  it('reads the file: the view with its layout, the warnings and the orphan entries', async () => {
    const view = await get<View>('/api/view?id=Req-1');
    expect(view.layout).toEqual({ nodes: { 'Req-1': { x: 10, y: 20 } }, links: {} });
    const files = await get<FilesResponse>('/api/files');
    const layoutWarnings = (f: FilesResponse) =>
      f.warnings.filter((w) => w.path.endsWith('.layout'));
    expect(layoutWarnings(files).map((w) => [w.kind, w.path, w.line])).toEqual([
      ['duplicate-layout-entry', 'visualspec.layout', 3],
    ]);
    expect(files.layoutOrphans).toBe(1);
    expect(files.files.some((f) => f.path.endsWith('visualspec.layout'))).toBe(false);
  });

  it('fixes a view, updates it and answers when the file is written', async () => {
    const fixed = await send('PUT', '/api/layout', {
      view: 'Req-1',
      replace: true,
      nodes: { 'Req-1': { x: 0, y: 0 }, 'Req-1.1': { x: 0, y: 100 } },
      links: { 'Req-1>containment>Req-1.1': { route: 'orthogonal', from: 'bottom', to: 'top' } },
    });
    expect(fixed.status).toBe(200);
    expect((JSON.parse(fixed.body) as LayoutResponse).layout?.nodes).toEqual({
      'Req-1': { x: 0, y: 0 },
      'Req-1.1': { x: 0, y: 100 },
    });
    // Two close changes: a single write, and both in the file.
    const [a, b] = await Promise.all([
      send('PUT', '/api/layout', { view: 'Req-1', nodes: { 'Req-1': { x: 5, y: 6 } } }),
      send('PUT', '/api/layout', { view: 'all', nodes: { 'Req-1': { x: 1, y: 1 } } }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(readFileSync(layoutFile, 'utf8')).toBe(
      [
        '%% visualspec:layout v1',
        '%% all node Req-1 {"x":1,"y":1}',
        '%% Req-1 node Req-1 {"x":5,"y":6}',
        '%% Req-1 node Req-1.1 {"x":0,"y":100}',
        '%% Req-1 edge Req-1>containment>Req-1.1 {"route":"orthogonal","from":"bottom","to":"top"}',
        '%% Req-9 node Req-9 {"x":0,"y":0}',
        'scritta a mano',
        '',
      ].join('\n'),
    );
    // The duplicate disappeared with the rewrite.
    const after = await get<FilesResponse>('/api/files');
    expect(after.warnings.filter((w) => w.path.endsWith('.layout'))).toEqual([]);
  });

  it('after a restart the saved position is still there', async () => {
    const reopened = await Project.open(root);
    const { viewLayout } = await import('@visualspec/core');
    expect(viewLayout(reopened.layout, 'Req-1')?.nodes['Req-1']).toEqual({ x: 5, y: 6 });
  });

  it('restores the automatic layout of a view', async () => {
    const res = await send('DELETE', '/api/layout?view=all');
    expect(JSON.parse(res.body)).toEqual({
      view: 'all',
      layout: null,
      direction: null,
      frame: null,
    });
    expect((await get<View>('/api/view?id=all')).layout).toBeUndefined();
    expect(readFileSync(layoutFile, 'utf8')).not.toContain('%% all ');
  });

  it('goes back to the automatic layout in a chosen direction, which the view reports (ADR-007 D2)', async () => {
    const res = await send('DELETE', '/api/layout?view=Req-1&direction=up');
    expect(JSON.parse(res.body)).toEqual({
      view: 'Req-1',
      layout: null,
      direction: 'up',
      frame: null,
    });
    const view = await get<View>('/api/view?id=Req-1');
    expect(view.direction).toBe('up');
    expect(view.layout).toBeUndefined();
    expect(readFileSync(layoutFile, 'utf8')).toContain('%% Req-1 view {"direction":"up"}\n');
    // Fixing the view does not remove the direction.
    await send('PUT', '/api/layout', {
      view: 'Req-1',
      replace: true,
      nodes: { 'Req-1': { x: 0, y: 0 } },
    });
    expect((await get<View>('/api/view?id=Req-1')).direction).toBe('up');
    expect((await send('DELETE', '/api/layout?view=Req-1&direction=left')).status).toBe(400);
    expect((await send('DELETE', '/api/layout?view=ADR-404&direction=up')).status).toBe(404);
    await send('DELETE', '/api/layout?view=Req-1');
    expect((await get<View>('/api/view?id=Req-1')).direction).toBeUndefined();
  });

  it('saves the frame of an automatic view without fixing it', async () => {
    const res = await send('PUT', '/api/layout', {
      view: 'Req-1',
      frame: { zoom: 0.75, origin: [100, 200] },
    });
    expect(JSON.parse(res.body)).toMatchObject({
      layout: null,
      frame: { zoom: 0.75, origin: [100, 200] },
    });
    const view = await get<View>('/api/view?id=Req-1');
    expect(view.frame).toEqual({ zoom: 0.75, origin: [100, 200] });
    expect(view.layout).toBeUndefined();
    expect(readFileSync(layoutFile, 'utf8')).toContain(
      '%% Req-1 view {"zoom":0.75,"origin":[100,200]}\n',
    );
    expect((await send('PUT', '/api/layout', { view: 'Req-1', frame: { zoom: -1 } })).status).toBe(
      400,
    );
    await send('DELETE', '/api/layout?view=Req-1');
    expect((await get<View>('/api/view?id=Req-1')).frame).toBeUndefined();
  });

  it('deletes the orphan entries', async () => {
    const res = await send('POST', '/api/layout/orphans');
    expect(JSON.parse(res.body) as OrphansResponse).toEqual({ removed: 1 });
    expect(readFileSync(layoutFile, 'utf8')).not.toContain('Req-9');
    expect((await get<FilesResponse>('/api/files')).layoutOrphans).toBe(0);
  });

  it('rejects invalid requests', async () => {
    const bad = async (body: unknown, status = 400) =>
      expect((await send('PUT', '/api/layout', body)).status).toBe(status);
    await bad({ view: 'Req-1', nodes: { 'Req-1': { x: 'a', y: 0 } } });
    await bad({ view: 'Req-1', links: { 'Req-1>x>Req-2': { route: 'curva' } } });
    await bad({ view: 'ADR-404', nodes: {} }, 404);
    expect((await send('GET', '/api/layout')).status).toBe(405);
    const text = await call(port, '/api/layout', {
      method: 'PUT',
      headers: { ...headers(), 'content-type': 'text/plain' },
      body: '{}',
    });
    expect(text.status).toBe(400);
    const origin = await call(port, '/api/layout?view=all', {
      method: 'DELETE',
      headers: { ...headers(), origin: 'http://evil.example' },
    });
    expect(origin.status).toBe(403);
  });

  it('creates the file at the first save, also without spec/', async () => {
    const plain = tempFolder({ 'requirements.md': '# R\n\n## Requisito 1 - A\n' });
    const project = await Project.open(plain);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 1, y: 2 } } }),
    ).saved;
    expect(readFileSync(join(plain, 'visualspec.layout'), 'utf8')).toContain('Req-1 {"x":1,"y":2}');
  });

  it('writes through a link inside the project, without replacing it', async () => {
    const linked = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'spec/data/layout.txt': '%% visualspec:layout v1\n',
    });
    symlinkSync(join(linked, 'spec/data/layout.txt'), join(linked, 'visualspec.layout'));
    const project = await Project.open(linked);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
    ).saved;
    expect(readFileSync(join(linked, 'spec/data/layout.txt'), 'utf8')).toContain('Req-1');
    expect(existsSync(join(linked, 'visualspec.layout'))).toBe(true);
  });

  it('a write error reaches the client', async () => {
    const ro = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 1 - A\n' });
    // A folder instead of the file: the replacement fails.
    writeFileSync(join(ro, 'spec/requirements.md'), '# R\n\n## Requisito 1 - A\n');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(join(ro, 'visualspec.layout'));
    const project = await Project.open(ro);
    const { updateView } = await import('@visualspec/core');
    await expect(
      project.changeLayout((l) => updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 0, y: 0 } } }))
        .saved,
    ).rejects.toThrow();
  });

  it('a file that exists but cannot be read is not overwritten', async () => {
    if (process.getuid?.() === 0) return; // root reads files without permissions too
    const locked = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'visualspec.layout': '%% visualspec:layout v1\n%% all node Req-1 {"x":1,"y":1}\n',
    });
    const file = join(locked, 'visualspec.layout');
    const { chmodSync } = await import('node:fs');
    chmodSync(file, 0o000);
    try {
      const project = await Project.open(locked);
      expect(project.layoutUnreadable).toBe('EACCES');
      expect(project.layout.warnings.map((w) => [w.kind, w.params, w.path])).toEqual([
        ['unreadable-file', { reason: 'EACCES' }, 'visualspec.layout'],
      ]);
      const { updateView } = await import('@visualspec/core');
      expect(() =>
        project.changeLayout((l) => updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 0, y: 0 } } })),
      ).toThrow(LayoutUnreadableError);
    } finally {
      chmodSync(file, 0o644);
    }
    expect(readFileSync(file, 'utf8')).toContain('%% all node Req-1 {"x":1,"y":1}');
  });

  it('recognises the file case-insensitively and writes to it', async () => {
    const mixed = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'VisualSpec.layout': '%% visualspec:layout v1\n%% all node Req-1 {"x":1,"y":1}\n',
    });
    const project = await Project.open(mixed);
    expect(project.layout.path).toBe('VisualSpec.layout');
    expect(project.layout.views.get('all')?.nodes.get('Req-1')).toEqual({ x: 1, y: 1 });
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
    ).saved;
    const text = readFileSync(join(mixed, 'VisualSpec.layout'), 'utf8');
    expect(text).toContain('%% all node Req-1 {"x":1,"y":1}');
    expect(text).toContain('%% Req-1 node Req-1 {"x":0,"y":0}');
  });

  it('writes the pending changes of all projects, also of one no longer open', async () => {
    const first = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 1 - A\n' });
    const project = await Project.open(first);
    const { updateView } = await import('@visualspec/core');
    void project.changeLayout((l) => updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 3, y: 4 } } }))
      .saved;
    await Project.flushAll();
    expect(readFileSync(join(first, 'visualspec.layout'), 'utf8')).toContain('Req-1 {"x":3,"y":4}');
  });

  it('after the write the warnings point to the lines of the reordered file', async () => {
    const folder = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'visualspec.layout': '%% visualspec:layout v1\n%% invalid line\n',
    });
    const project = await Project.open(folder);
    expect(project.layout.warnings.map((w) => [w.kind, w.line])).toEqual([
      ['invalid-layout-line', 2],
    ]);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
    ).saved;
    // The kept line goes to the end, after the new entry.
    expect(readFileSync(join(folder, 'visualspec.layout'), 'utf8').split('\n')[2]).toBe(
      '%% invalid line',
    );
    expect(project.layout.warnings.map((w) => [w.kind, w.line])).toEqual([
      ['invalid-layout-line', 3],
    ]);
  });

  it('remembers the number of orphan entries until the layout changes', async () => {
    const folder = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'visualspec.layout': '%% visualspec:layout v1\n%% Req-1 node Req-9 {"x":0,"y":0}\n',
    });
    const project = await Project.open(folder);
    expect(project.layoutOrphans).toBe(1);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-8': { x: 0, y: 0 } } }),
    ).saved;
    expect(project.layoutOrphans).toBe(2);
  });

  it('recognises as its own also the writes before the last one (ADR-008 D2)', async () => {
    const folder = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 1 - A\n' });
    const project = await Project.open(folder);
    const file = join(folder, 'visualspec.layout');
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 1, y: 1 } } }),
    ).saved;
    const first = readFileSync(file, 'utf8');
    await project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 2, y: 2 } } }),
    ).saved;
    // The event of the first write arrives late and the file read is still that one: it is not an external change.
    writeFileSync(file, first);
    expect(await project.refresh(['visualspec.layout'])).toEqual({
      documents: [],
      layout: false,
      diagrams: [],
      formats: false,
      formatInfo: false,
      warnings: false,
    });
    expect(project.layout.views.get('Req-1')?.nodes.get('Req-1')).toEqual({ x: 2, y: 2 });
    // A content never written by the application is an external change.
    writeFileSync(file, '%% visualspec:layout v1\n%% Req-1 node Req-1 {"x":7,"y":7}\n');
    expect((await project.refresh(['visualspec.layout'])).layout).toBe(true);
    expect(project.layout.views.get('Req-1')?.nodes.get('Req-1')).toEqual({ x: 7, y: 7 });
  });

  it('a change not yet written stays if the file changes from outside in the meantime (ADR-008 D2)', async () => {
    const folder = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n\n## Requisito 2 - B\n',
    });
    const project = await Project.open(folder);
    const file = join(folder, 'visualspec.layout');
    const { updateView } = await import('@visualspec/core');
    // The change counts in memory; the write is still pending when the file changes from outside.
    const { saved } = project.changeLayout((l) =>
      updateView(l, 'Req-1', { nodes: { 'Req-1': { x: 1, y: 1 } } }),
    );
    writeFileSync(file, '%% visualspec:layout v1\n%% Req-1 node Req-2 {"x":5,"y":5}\n');
    expect((await project.refresh(['visualspec.layout'])).layout).toBe(true);
    await saved;
    await project.flush();
    const nodes = project.layout.views.get('Req-1')?.nodes;
    expect(nodes?.get('Req-1')).toEqual({ x: 1, y: 1 });
    expect(nodes?.get('Req-2')).toEqual({ x: 5, y: 5 });
    const written = readFileSync(file, 'utf8');
    expect(written).toContain('Req-1 {"x":1,"y":1}');
    expect(written).toContain('Req-2 {"x":5,"y":5}');
  });
});
