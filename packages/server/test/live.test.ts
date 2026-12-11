import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import type { FilesResponse, ServerEvent, View } from '@visualspec/protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { AppState } from '../src/http/api';
import { Events } from '../src/http/events';
import { setProject } from '../src/http/live';
import { startServer } from '../src/http/server';
import { Project } from '../src/project/project';
import { call, tempFolder } from './helpers';

// Auto refresh (ADR-008; Requirement 13): watching the folder and notices on the WebSocket.
const TOKEN = 'token-live';
let server: Server;
let port: number;
let state: AppState;

const root = tempFolder({
  'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
  'spec/note.md': '# Note\n',
});
const file = (path: string) => join(root, 'spec', path);

beforeAll(async () => {
  state = {
    version: '1.0.0',
    project: undefined,
    cwd: root,
    live: { events: new Events(), poll: false },
  };
  await setProject(state, await Project.open(root));
  await state.watching;
  ({ server, port } = await startServer({ token: TOKEN, publicDir: undefined, state }, 0));
});
afterAll(async () => {
  await state.stopWatching?.();
  state.live?.events.close();
  await new Promise<void>((ok) => server.close(() => ok()));
});

const cookie = () => `visualspec-token-${port}=${TOKEN}`;
const get = async <T>(path: string) =>
  JSON.parse((await call(port, path, { headers: { cookie: cookie() } })).body) as T;

/** A tab connected to the notices, which collects the events received. */
async function connect(headers: Record<string, string> = {}) {
  const events: ServerEvent[] = [];
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/events`, {
    headers: { cookie: cookie(), origin: `http://127.0.0.1:${port}`, ...headers },
  });
  socket.on('message', (data) => events.push(JSON.parse(String(data)) as ServerEvent));
  await new Promise<void>((ok, fail) => {
    socket.once('open', () => ok());
    socket.once('error', fail);
  });
  /** Waits for an event that meets the condition. */
  const next = async (match: (e: ServerEvent) => boolean, timeout = 5000) => {
    const start = Date.now();
    for (;;) {
      const found = events.find(match);
      if (found) return found;
      if (Date.now() - start > timeout)
        throw new Error(`Evento non arrivato: ${JSON.stringify(events)}`);
      await new Promise((ok) => setTimeout(ok, 20));
    }
  };
  return { socket, events, next };
}

/** The status of the response to a rejected WebSocket request. */
function refused(headers: Record<string, string>, path = '/api/events') {
  return new Promise<number>((ok) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    socket.on('unexpected-response', (_req, res) => ok(res.statusCode ?? 0));
    socket.on('open', () => ok(101));
    socket.on('error', () => {});
  });
}

describe('notices (ADR-008 D3)', () => {
  it('on connection the tab receives the current revision', async () => {
    const tab = await connect();
    const hello = await tab.next((e) => e.type === 'welcome');
    expect(hello.revision).toBe(state.live!.events.revision);
    tab.socket.close();
  });

  it('rejects connections without token, from another Origin or without Origin (ADR-002 D3)', async () => {
    const origin = `http://127.0.0.1:${port}`;
    expect(await refused({ origin })).toBe(403);
    expect(await refused({ origin, cookie: `visualspec-token-${port}=sbagliato` })).toBe(403);
    expect(await refused({ origin: 'http://esempio.it', cookie: cookie() })).toBe(403);
    expect(await refused({ cookie: cookie() })).toBe(403);
    expect(await refused({ origin, cookie: cookie(), host: 'esempio.it' })).toBe(403);
    expect(await refused({ origin, cookie: cookie() }, '/api/altro')).toBe(404);
  });
});

describe('refresh from disk (ADR-008 D1)', () => {
  it('a changed document is reread: the view changes and the tabs receive the touched paths', async () => {
    const tab = await connect();
    writeFileSync(file('requirements.md'), '# R\n\n## Requisito 1 - A\n\n## Requisito 2 - B\n');
    const event = await tab.next((e) => e.type === 'project');
    expect(event).toMatchObject({ type: 'project', paths: ['spec/requirements.md'] });
    expect(event.revision).toBeGreaterThan(0);
    const view = await get<View>('/api/view?id=doc:requirements.md');
    expect(view.nodes.map((n) => n.id)).toEqual(['Req-1', 'Req-2']);
    tab.socket.close();
  });

  it('a file created or deleted updates the file list too', async () => {
    const tab = await connect();
    writeFileSync(file('altro.md'), '# Altro\n');
    await tab.next((e) => e.type === 'project' && e.paths.includes('spec/altro.md'));
    expect((await get<FilesResponse>('/api/files')).files.map((f) => f.path)).toContain(
      'spec/altro.md',
    );
    rmSync(file('note.md'));
    await tab.next((e) => e.type === 'project' && e.paths.includes('spec/note.md'));
    expect((await get<FilesResponse>('/api/files')).files.map((f) => f.path)).not.toContain(
      'spec/note.md',
    );
    tab.socket.close();
  });

  it('a save without changes produces no notices', async () => {
    const tab = await connect();
    const before = state.live!.events.revision;
    writeFileSync(file('requirements.md'), readFileSync(file('requirements.md')));
    await new Promise((ok) => setTimeout(ok, 800));
    expect(state.live!.events.revision).toBe(before);
    tab.socket.close();
  });

  it('also watches a format folder created later, but not the rest of the project (ADR-012 D4)', async () => {
    const tab = await connect();
    const before = state.live!.events.revision;
    writeFileSync(join(root, 'LEGGIMI.md'), '# Fuori\n');
    await new Promise((ok) => setTimeout(ok, 800));
    expect(state.live!.events.revision).toBe(before);
    mkdirSync(join(root, 'openspec', 'specs', 'auth'), { recursive: true });
    writeFileSync(join(root, 'openspec', 'specs', 'auth', 'spec.md'), '# Auth\n');
    await tab.next((e) => e.type === 'project' && e.paths.includes('openspec/specs/auth/spec.md'));
    // The requirements stay in the format in use; the new format is reported.
    const files = await get<FilesResponse>('/api/files');
    expect(files.warnings.map((w) => w.kind)).toContain('format-mismatch');
    expect(files.root).toBe('spec');
    rmSync(join(root, 'openspec'), { recursive: true });
    await tab.next((e) => e.type === 'project' && e.revision > before + 1);
    tab.socket.close();
  });

  it('the layout written by the application does not come back as an external change, the one written from outside does (D2)', async () => {
    const tab = await connect();
    const put = await call(port, '/api/layout', {
      method: 'PUT',
      headers: {
        cookie: cookie(),
        'content-type': 'application/json',
        'x-visualspec-tab': 'scheda-1',
      },
      body: JSON.stringify({ view: 'Req-1', nodes: { 'Req-1': { x: 1, y: 2 } } }),
    });
    expect(put.status).toBe(200);
    // The notice carries the tab that caused the change.
    expect(await tab.next((e) => e.type === 'layout')).toMatchObject({
      views: ['Req-1'],
      source: 'scheda-1',
    });
    // The watcher sees the write, but recognises the content: no `layout` notice without a view.
    await new Promise((ok) => setTimeout(ok, 800));
    expect(tab.events.filter((e) => e.type === 'layout')).toHaveLength(1);

    writeFileSync(
      join(root, 'visualspec.layout'),
      '%% visualspec:layout v1\n%% Req-1 node Req-1 {"x":50,"y":60}\n',
    );
    expect(await tab.next((e) => e.type === 'layout' && e.views === null)).toMatchObject({
      type: 'layout',
    });
    const view = await get<View>('/api/view?id=Req-1');
    expect(view.layout?.nodes['Req-1']).toEqual({ x: 50, y: 60 });
    tab.socket.close();
  });

  it('opening another project the tabs know it, and the old folder is no longer watched', async () => {
    const tab = await connect();
    const other = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 7 - Z\n' });
    const opened = await call(port, '/api/project', {
      method: 'POST',
      headers: { cookie: cookie(), 'content-type': 'application/json' },
      body: JSON.stringify({ folder: other }),
    });
    expect(opened.status).toBe(200);
    await tab.next((e) => e.type === 'opened');
    const before = state.live!.events.revision;
    writeFileSync(file('requirements.md'), '# R\n\n## Requisito 9 - C\n');
    await new Promise((ok) => setTimeout(ok, 800));
    expect(state.live!.events.revision).toBe(before);
    tab.socket.close();
  });
});
