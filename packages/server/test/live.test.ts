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

// Aggiornamento automatico (ADR-008; Requisito 13): osservazione della cartella e notifiche sul WebSocket.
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

/** Una scheda collegata alle notifiche, che raccoglie gli eventi ricevuti. */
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
  /** Aspetta un evento che soddisfa la condizione. */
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

/** Lo stato della risposta a una richiesta di WebSocket rifiutata. */
function refused(headers: Record<string, string>, path = '/api/events') {
  return new Promise<number>((ok) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    socket.on('unexpected-response', (_req, res) => ok(res.statusCode ?? 0));
    socket.on('open', () => ok(101));
    socket.on('error', () => {});
  });
}

describe('notifiche (ADR-008 D3)', () => {
  it('alla connessione la scheda riceve la revisione attuale', async () => {
    const tab = await connect();
    const hello = await tab.next((e) => e.type === 'benvenuto');
    expect(hello.revision).toBe(state.live!.events.revision);
    tab.socket.close();
  });

  it('rifiuta connessioni senza token, da un altro Origin o senza Origin (ADR-002 D3)', async () => {
    const origin = `http://127.0.0.1:${port}`;
    expect(await refused({ origin })).toBe(403);
    expect(await refused({ origin, cookie: `visualspec-token-${port}=sbagliato` })).toBe(403);
    expect(await refused({ origin: 'http://esempio.it', cookie: cookie() })).toBe(403);
    expect(await refused({ cookie: cookie() })).toBe(403);
    expect(await refused({ origin, cookie: cookie(), host: 'esempio.it' })).toBe(403);
    expect(await refused({ origin, cookie: cookie() }, '/api/altro')).toBe(404);
  });
});

describe('aggiornamento dal disco (ADR-008 D1)', () => {
  it('un documento modificato si rilegge: la vista cambia e le schede ricevono i percorsi toccati', async () => {
    const tab = await connect();
    writeFileSync(file('requirements.md'), '# R\n\n## Requisito 1 - A\n\n## Requisito 2 - B\n');
    const event = await tab.next((e) => e.type === 'progetto');
    expect(event).toMatchObject({ type: 'progetto', paths: ['spec/requirements.md'] });
    expect(event.revision).toBeGreaterThan(0);
    const view = await get<View>('/api/view?id=requirements');
    expect(view.nodes.map((n) => n.id)).toEqual(['Req-1', 'Req-2']);
    tab.socket.close();
  });

  it('un file creato o eliminato aggiorna anche l’elenco dei file', async () => {
    const tab = await connect();
    writeFileSync(file('altro.md'), '# Altro\n');
    await tab.next((e) => e.type === 'progetto' && e.paths.includes('spec/altro.md'));
    expect((await get<FilesResponse>('/api/files')).files.map((f) => f.path)).toContain(
      'spec/altro.md',
    );
    rmSync(file('note.md'));
    await tab.next((e) => e.type === 'progetto' && e.paths.includes('spec/note.md'));
    expect((await get<FilesResponse>('/api/files')).files.map((f) => f.path)).not.toContain(
      'spec/note.md',
    );
    tab.socket.close();
  });

  it('un salvataggio senza cambiamenti non produce notifiche', async () => {
    const tab = await connect();
    const before = state.live!.events.revision;
    writeFileSync(file('requirements.md'), readFileSync(file('requirements.md')));
    await new Promise((ok) => setTimeout(ok, 800));
    expect(state.live!.events.revision).toBe(before);
    tab.socket.close();
  });

  it('osserva anche la cartella di un formato creata dopo, ma non il resto del progetto (ADR-012 D4)', async () => {
    const tab = await connect();
    const before = state.live!.events.revision;
    writeFileSync(join(root, 'LEGGIMI.md'), '# Fuori\n');
    await new Promise((ok) => setTimeout(ok, 800));
    expect(state.live!.events.revision).toBe(before);
    mkdirSync(join(root, 'openspec', 'specs', 'auth'), { recursive: true });
    writeFileSync(join(root, 'openspec', 'specs', 'auth', 'spec.md'), '# Auth\n');
    await tab.next((e) => e.type === 'progetto' && e.paths.includes('openspec/specs/auth/spec.md'));
    // I requisiti restano nel formato in uso; il nuovo formato si segnala.
    const files = await get<FilesResponse>('/api/files');
    expect(files.warnings.map((w) => w.kind)).toContain('formato-diverso');
    expect(files.roots).toEqual(['spec']);
    rmSync(join(root, 'openspec'), { recursive: true });
    await tab.next((e) => e.type === 'progetto' && e.revision > before + 1);
    tab.socket.close();
  });

  it('il layout scritto dall’applicazione non torna come cambiamento esterno, quello scritto da fuori sì (D2)', async () => {
    const tab = await connect();
    const put = await call(port, '/api/layout', {
      method: 'PUT',
      headers: {
        cookie: cookie(),
        'content-type': 'application/json',
        'x-visualspec-tab': 'scheda-1',
      },
      body: JSON.stringify({ view: 'requirements', nodes: { 'Req-1': { x: 1, y: 2 } } }),
    });
    expect(put.status).toBe(200);
    // La notifica porta la scheda che ha causato il cambiamento.
    expect(await tab.next((e) => e.type === 'layout')).toMatchObject({
      views: ['requirements'],
      source: 'scheda-1',
    });
    // L'osservatore vede la scrittura, ma riconosce il contenuto: nessuna notifica `layout` senza vista.
    await new Promise((ok) => setTimeout(ok, 800));
    expect(tab.events.filter((e) => e.type === 'layout')).toHaveLength(1);

    writeFileSync(
      file('visualspec.layout'),
      '%% visualspec:layout v1\n%% requirements node Req-1 {"x":50,"y":60}\n',
    );
    expect(await tab.next((e) => e.type === 'layout' && e.views === null)).toMatchObject({
      type: 'layout',
    });
    const view = await get<View>('/api/view?id=requirements');
    expect(view.layout?.nodes['Req-1']).toEqual({ x: 50, y: 60 });
    tab.socket.close();
  });

  it('aprendo un altro progetto le schede lo sanno, e la cartella vecchia non si osserva più', async () => {
    const tab = await connect();
    const other = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 7 - Z\n' });
    const opened = await call(port, '/api/project', {
      method: 'POST',
      headers: { cookie: cookie(), 'content-type': 'application/json' },
      body: JSON.stringify({ folder: other }),
    });
    expect(opened.status).toBe(200);
    await tab.next((e) => e.type === 'apertura');
    const before = state.live!.events.revision;
    writeFileSync(file('requirements.md'), '# R\n\n## Requisito 9 - C\n');
    await new Promise((ok) => setTimeout(ok, 800));
    expect(state.live!.events.revision).toBe(before);
    tab.socket.close();
  });
});
