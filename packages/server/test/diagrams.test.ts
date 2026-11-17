import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import type { DiagramSource, DocumentResponse, ServerEvent } from '@visualspec/protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { AppState } from '../src/http/api';
import { Events } from '../src/http/events';
import { setProject } from '../src/http/live';
import { startServer } from '../src/http/server';
import { Project } from '../src/project/project';
import { call, tempFolder } from './helpers';

// Diagrammi (ADR-004 D3; Requisiti 13 e 15): lettura, scrittura di file e blocchi, creazione, notifiche.
const TOKEN = 'token-diagrammi';
let server: Server;
let port: number;
let state: AppState;

/** Un documento con fine riga \r\n, BOM e due blocchi: la scrittura di un blocco non deve toccare il resto. */
const DOC =
  '﻿# Modello\r\n\r\nTesto prima.\r\n\r\n```mermaid\r\nflowchart LR\r\n  a --> b\r\n```\r\n\r\n- voce\r\n\r\n  ```mermaid\r\n  classDiagram\r\n  ```\r\nfine senza a capo';
const root = tempFolder({
  'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
  'spec/model.md': DOC,
  'spec/diagrammi/contesto.mermaid': 'flowchart TD\n  x --> y\n',
});
const archyne = tempFolder({ 'index.html': '<!doctype html><title>archyne</title>' });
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
  ({ server, port } = await startServer(
    { token: TOKEN, publicDir: undefined, archyneDir: archyne, state },
    0,
  ));
});
afterAll(async () => {
  await state.stopWatching?.();
  state.live?.events.close();
  await new Promise<void>((ok) => server.close(() => ok()));
});

const cookie = () => `visualspec-token-${port}=${TOKEN}`;
const get = (path: string) => call(port, path, { headers: { cookie: cookie() } });
const send = (method: string, path: string, body: unknown, tab?: string) =>
  call(port, path, {
    method,
    headers: {
      cookie: cookie(),
      'content-type': 'application/json',
      ...(tab ? { 'x-visualspec-tab': tab } : {}),
    },
    body: JSON.stringify(body),
  });
const json = <T>(r: { body: string }) => JSON.parse(r.body) as T;

/** Una scheda collegata alle notifiche. */
async function connect() {
  const events: ServerEvent[] = [];
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/events`, {
    headers: { cookie: cookie(), origin: `http://127.0.0.1:${port}` },
  });
  socket.on('message', (data) => events.push(JSON.parse(String(data)) as ServerEvent));
  await new Promise<void>((ok) => socket.once('open', () => ok()));
  const next = async (match: (e: ServerEvent) => boolean) => {
    for (let i = 0; i < 250; i++) {
      const found = events.find(match);
      if (found) return found;
      await new Promise((ok) => setTimeout(ok, 20));
    }
    throw new Error(`Evento non arrivato: ${JSON.stringify(events)}`);
  };
  return { socket, events, next };
}

describe('lettura dei diagrammi', () => {
  it('legge un file di diagramma e un blocco di un documento', async () => {
    expect(
      json<DiagramSource>(await get('/api/diagram?path=spec/diagrammi/contesto.mermaid')),
    ).toEqual({ path: 'spec/diagrammi/contesto.mermaid', text: 'flowchart TD\n  x --> y\n' });
    expect(json<DiagramSource>(await get('/api/diagram?path=spec/model.md&block=1'))).toEqual({
      path: 'spec/model.md',
      block: 1,
      text: 'classDiagram\n',
    });
  });

  it('rifiuta percorsi che non sono diagrammi del progetto e blocchi che non esistono', async () => {
    expect((await get('/api/diagram?path=spec/model.md')).status).toBe(404);
    expect((await get('/api/diagram?path=../segreto.mermaid')).status).toBe(404);
    expect((await get('/api/diagram?path=spec/diagrammi/contesto.mermaid&block=0')).status).toBe(
      404,
    );
    expect((await get('/api/diagram?path=spec/model.md&block=7')).status).toBe(404);
    expect((await get('/api/diagram?path=spec/model.md&block=-1')).status).toBe(400);
  });
});

describe('scrittura di un blocco (ADR-004 D3)', () => {
  it('sostituisce solo il blocco: il resto del file resta identico byte per byte', async () => {
    const tab = await connect();
    const r = await send(
      'PUT',
      '/api/diagram',
      {
        path: 'spec/model.md',
        block: 0,
        base: 'flowchart LR\n  a --> b\n',
        text: 'flowchart TD\n  c --> d\n',
      },
      'scheda-1',
    );
    expect(r.status).toBe(200);
    expect(json<DiagramSource>(r)).toEqual({
      path: 'spec/model.md',
      block: 0,
      text: 'flowchart TD\n  c --> d\n',
    });
    expect(readFileSync(file('model.md'), 'utf8')).toBe(
      DOC.replace('flowchart LR\r\n  a --> b\r\n', 'flowchart TD\r\n  c --> d\r\n'),
    );
    // Il documento vale subito, e le altre schede lo sanno; l'osservatore riconosce la scrittura.
    const doc = json<DocumentResponse>(await get('/api/document?path=spec/model.md'));
    expect(doc.diagrams[0]!.code).toBe('flowchart TD\n  c --> d\n');
    expect(await tab.next((e) => e.type === 'progetto')).toMatchObject({
      paths: ['spec/model.md'],
      source: 'scheda-1',
    });
    await new Promise((ok) => setTimeout(ok, 800));
    expect(tab.events.filter((e) => e.type === 'progetto')).toHaveLength(1);
    tab.socket.close();
  });

  it('rifiuta un blocco cambiato, mancante o un testo che chiuderebbe il blocco', async () => {
    const before = readFileSync(file('model.md'));
    const put = (block: number, base: string, text: string) =>
      send('PUT', '/api/diagram', { path: 'spec/model.md', block, base, text });
    expect(json<{ error: string }>(await put(0, 'flowchart LR\n  a --> b\n', 'x'))).toEqual({
      error: 'diagramma-cambiato',
    });
    expect((await put(9, '', 'x')).status).toBe(409);
    expect(json<{ error: string }>(await put(1, 'classDiagram\n', 'a\n```\nb\n'))).toEqual({
      error: 'diagramma-non-valido',
    });
    expect(readFileSync(file('model.md')).equals(before)).toBe(true);
  });
});

describe('file di diagramma', () => {
  it('scrive il file se non è cambiato, e lo segnala alle altre schede', async () => {
    const tab = await connect();
    const r = await send(
      'PUT',
      '/api/diagram',
      {
        path: 'spec/diagrammi/contesto.mermaid',
        base: 'flowchart TD\n  x --> y\n',
        text: 'flowchart TD\n  x --> z\n',
      },
      'scheda-2',
    );
    expect(r.status).toBe(200);
    expect(readFileSync(file('diagrammi/contesto.mermaid'), 'utf8')).toBe(
      'flowchart TD\n  x --> z\n',
    );
    expect(await tab.next((e) => e.type === 'diagramma')).toMatchObject({
      path: 'spec/diagrammi/contesto.mermaid',
      source: 'scheda-2',
    });
    // Un base vecchio è un conflitto: il file è cambiato.
    const stale = await send('PUT', '/api/diagram', {
      path: 'spec/diagrammi/contesto.mermaid',
      base: 'flowchart TD\n  x --> y\n',
      text: 'boh',
    });
    expect(stale.status).toBe(409);
    tab.socket.close();
  });

  it('un file cambiato da fuori arriva come notifica `diagramma` senza scheda', async () => {
    const tab = await connect();
    writeFileSync(file('diagrammi/contesto.mermaid'), 'flowchart LR\n  fuori --> qui\n');
    expect(await tab.next((e) => e.type === 'diagramma' && e.source === undefined)).toMatchObject({
      path: 'spec/diagrammi/contesto.mermaid',
    });
    tab.socket.close();
  });

  it('crea un file nuovo dentro la cartella delle specifiche, e solo lì', async () => {
    const created = await send('POST', '/api/diagram', { path: 'spec/nuovi/stati.mermaid' });
    expect(created.status).toBe(201);
    expect(readFileSync(file('nuovi/stati.mermaid'), 'utf8')).toBe('flowchart TD\n');
    expect(
      json<{ files: { path: string }[] }>(await get('/api/files')).files.map((f) => f.path),
    ).toContain('spec/nuovi/stati.mermaid');
    expect((await send('POST', '/api/diagram', { path: 'spec/nuovi/stati.mermaid' })).status).toBe(
      409,
    );
    for (const path of [
      'fuori.mermaid',
      'spec/../fuori.mermaid',
      'spec/.nascosta/a.mermaid',
      'spec/a.md',
      'spec/node_modules/a.mermaid',
    ])
      expect((await send('POST', '/api/diagram', { path })).status, path).toBe(400);
  });

  it('non crea cartelle fuori dal progetto attraverso un collegamento (ADR-002 D3)', async () => {
    const outside = tempFolder({});
    symlinkSync(outside, file('esterna'));
    const r = await send('POST', '/api/diagram', { path: 'spec/esterna/a/b/x.mermaid' });
    expect(r.status).toBe(400);
    expect(existsSync(join(outside, 'a'))).toBe(false);
  });
});

describe('metadati del documento scritto', () => {
  it('scrivendo un blocco il documento tiene i permessi e i collegamenti', async () => {
    const path = 'spec/permessi.md';
    writeFileSync(file('permessi.md'), '# P\n\n```mermaid\nflowchart LR\n```\n');
    chmodSync(file('permessi.md'), 0o640);
    linkSync(file('permessi.md'), file('collegato.txt'));
    await state.project!.refresh([path]);
    const r = await send('PUT', '/api/diagram', {
      path,
      block: 0,
      base: 'flowchart LR\n',
      text: 'flowchart TD\n',
    });
    expect(r.status).toBe(200);
    expect(statSync(file('permessi.md')).mode & 0o777).toBe(0o640);
    expect(readFileSync(file('collegato.txt'), 'utf8')).toContain('flowchart TD');

    // Senza altri collegamenti la scrittura è atomica, e i permessi restano.
    writeFileSync(file('solo.md'), '# S\n\n```mermaid\nflowchart LR\n```\n');
    chmodSync(file('solo.md'), 0o600);
    await state.project!.refresh(['spec/solo.md']);
    const s = await send('PUT', '/api/diagram', {
      path: 'spec/solo.md',
      block: 0,
      base: 'flowchart LR\n',
      text: 'flowchart TD\n',
    });
    expect(s.status).toBe(200);
    expect(statSync(file('solo.md')).mode & 0o777).toBe(0o600);
  });
});

describe('archyne (ADR-004 D2)', () => {
  it('è servito su /archyne/ con il token, e non fuori dalla sua cartella', async () => {
    mkdirSync(join(archyne, 'assets'), { recursive: true });
    writeFileSync(join(archyne, 'assets', 'a.js'), 'export {}');
    expect((await get('/archyne/')).body).toContain('<title>archyne</title>');
    expect((await get('/archyne/assets/a.js')).headers['content-type']).toContain('javascript');
    expect((await get('/archyne')).status).toBe(301);
    expect((await get('/archyne/../package.json')).status).toBe(404);
    expect((await get('/archyne/nessuno.js')).status).toBe(404);
    expect((await call(port, '/archyne/')).status).toBe(403);
  });
});
