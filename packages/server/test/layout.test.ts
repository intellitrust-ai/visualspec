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
  'spec/visualspec.layout': [
    '%% visualspec:layout v1',
    '%% requirements node Req-1 {"x":10,"y":20}',
    '%% requirements node Req-1 {"x":99,"y":99}',
    '%% Req-9 node Req-9 {"x":0,"y":0}',
    'scritta a mano',
    '',
  ].join('\n'),
});
const layoutFile = join(root, 'spec/visualspec.layout');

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

describe('layout salvato (ADR-001; ADR-007 D2)', () => {
  it('legge il file: la vista con il suo layout, gli avvisi e le voci orfane', async () => {
    const view = await get<View>('/api/view?id=requirements');
    expect(view.layout).toEqual({ nodes: { 'Req-1': { x: 10, y: 20 } }, links: {} });
    const files = await get<FilesResponse>('/api/files');
    const layoutWarnings = (f: FilesResponse) =>
      f.warnings.filter((w) => w.path.endsWith('.layout'));
    expect(layoutWarnings(files).map((w) => [w.kind, w.path, w.line])).toEqual([
      ['layout-voce-duplicata', 'spec/visualspec.layout', 3],
    ]);
    expect(files.layoutOrphans).toBe(1);
    expect(files.files.some((f) => f.path.endsWith('visualspec.layout'))).toBe(false);
  });

  it('fissa una vista, la aggiorna e risponde quando il file è scritto', async () => {
    const fixed = await send('PUT', '/api/layout', {
      view: 'requirements',
      replace: true,
      nodes: { 'Req-1': { x: 0, y: 0 }, 'Req-1.1': { x: 0, y: 100 } },
      links: { 'Req-1>containment>Req-1.1': { route: 'orthogonal', from: 'bottom', to: 'top' } },
    });
    expect(fixed.status).toBe(200);
    expect((JSON.parse(fixed.body) as LayoutResponse).layout?.nodes).toEqual({
      'Req-1': { x: 0, y: 0 },
      'Req-1.1': { x: 0, y: 100 },
    });
    // Due modifiche ravvicinate: una sola scrittura, ed entrambe nel file.
    const [a, b] = await Promise.all([
      send('PUT', '/api/layout', { view: 'requirements', nodes: { 'Req-1': { x: 5, y: 6 } } }),
      send('PUT', '/api/layout', { view: 'all', nodes: { 'Req-1': { x: 1, y: 1 } } }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(readFileSync(layoutFile, 'utf8')).toBe(
      [
        '%% visualspec:layout v1',
        '%% all node Req-1 {"x":1,"y":1}',
        '%% Req-9 node Req-9 {"x":0,"y":0}',
        '%% requirements node Req-1 {"x":5,"y":6}',
        '%% requirements node Req-1.1 {"x":0,"y":100}',
        '%% requirements edge Req-1>containment>Req-1.1 {"route":"orthogonal","from":"bottom","to":"top"}',
        'scritta a mano',
        '',
      ].join('\n'),
    );
    // Il duplicato è sparito con la riscrittura.
    const after = await get<FilesResponse>('/api/files');
    expect(after.warnings.filter((w) => w.path.endsWith('.layout'))).toEqual([]);
  });

  it('dopo un riavvio la posizione salvata è ancora lì', async () => {
    const reopened = await Project.open(root);
    const { viewLayout } = await import('@visualspec/core');
    expect(viewLayout(reopened.layout, 'requirements')?.nodes['Req-1']).toEqual({ x: 5, y: 6 });
  });

  it('ripristina il layout automatico di una vista', async () => {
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

  it('torna al layout automatico in una direzione scelta, che la vista riporta (ADR-007 D2)', async () => {
    const res = await send('DELETE', '/api/layout?view=requirements&direction=up');
    expect(JSON.parse(res.body)).toEqual({
      view: 'requirements',
      layout: null,
      direction: 'up',
      frame: null,
    });
    const view = await get<View>('/api/view?id=requirements');
    expect(view.direction).toBe('up');
    expect(view.layout).toBeUndefined();
    expect(readFileSync(layoutFile, 'utf8')).toContain('%% requirements view {"direction":"up"}\n');
    // Fissare la vista non toglie la direzione.
    await send('PUT', '/api/layout', {
      view: 'requirements',
      replace: true,
      nodes: { 'Req-1': { x: 0, y: 0 } },
    });
    expect((await get<View>('/api/view?id=requirements')).direction).toBe('up');
    expect((await send('DELETE', '/api/layout?view=requirements&direction=left')).status).toBe(400);
    expect((await send('DELETE', '/api/layout?view=ADR-404&direction=up')).status).toBe(404);
    await send('DELETE', '/api/layout?view=requirements');
    expect((await get<View>('/api/view?id=requirements')).direction).toBeUndefined();
  });

  it("salva l'inquadratura di una vista automatica senza fissarla", async () => {
    const res = await send('PUT', '/api/layout', {
      view: 'requirements',
      frame: { zoom: 0.75, origin: [100, 200] },
    });
    expect(JSON.parse(res.body)).toMatchObject({
      layout: null,
      frame: { zoom: 0.75, origin: [100, 200] },
    });
    const view = await get<View>('/api/view?id=requirements');
    expect(view.frame).toEqual({ zoom: 0.75, origin: [100, 200] });
    expect(view.layout).toBeUndefined();
    expect(readFileSync(layoutFile, 'utf8')).toContain(
      '%% requirements view {"zoom":0.75,"origin":[100,200]}\n',
    );
    expect(
      (await send('PUT', '/api/layout', { view: 'requirements', frame: { zoom: -1 } })).status,
    ).toBe(400);
    await send('DELETE', '/api/layout?view=requirements');
    expect((await get<View>('/api/view?id=requirements')).frame).toBeUndefined();
  });

  it('elimina le voci orfane', async () => {
    const res = await send('POST', '/api/layout/orphans');
    expect(JSON.parse(res.body) as OrphansResponse).toEqual({ removed: 1 });
    expect(readFileSync(layoutFile, 'utf8')).not.toContain('Req-9');
    expect((await get<FilesResponse>('/api/files')).layoutOrphans).toBe(0);
  });

  it('rifiuta richieste non valide', async () => {
    const bad = async (body: unknown, status = 400) =>
      expect((await send('PUT', '/api/layout', body)).status).toBe(status);
    await bad({ view: 'requirements', nodes: { 'Req-1': { x: 'a', y: 0 } } });
    await bad({ view: 'requirements', links: { 'Req-1>x>Req-2': { route: 'curva' } } });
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

  it('crea il file al primo salvataggio, anche senza spec/', async () => {
    const plain = tempFolder({ 'requirements.md': '# R\n\n## Requisito 1 - A\n' });
    const project = await Project.open(plain);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 1, y: 2 } } }),
    ).saved;
    expect(readFileSync(join(plain, 'visualspec.layout'), 'utf8')).toContain('Req-1 {"x":1,"y":2}');
  });

  it('scrive attraverso un collegamento interno al progetto, senza sostituirlo', async () => {
    const linked = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'spec/data/layout.txt': '%% visualspec:layout v1\n',
    });
    symlinkSync(join(linked, 'spec/data/layout.txt'), join(linked, 'spec/visualspec.layout'));
    const project = await Project.open(linked);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
    ).saved;
    expect(readFileSync(join(linked, 'spec/data/layout.txt'), 'utf8')).toContain('Req-1');
    expect(existsSync(join(linked, 'spec/visualspec.layout'))).toBe(true);
  });

  it('un errore di scrittura arriva al client', async () => {
    const ro = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 1 - A\n' });
    // Una cartella al posto del file: la sostituzione non riesce.
    writeFileSync(join(ro, 'spec/requirements.md'), '# R\n\n## Requisito 1 - A\n');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(join(ro, 'spec/visualspec.layout'));
    const project = await Project.open(ro);
    const { updateView } = await import('@visualspec/core');
    await expect(
      project.changeLayout((l) =>
        updateView(l, 'requirements', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
      ).saved,
    ).rejects.toThrow();
  });

  it('un file che esiste ma non si legge non viene sovrascritto', async () => {
    if (process.getuid?.() === 0) return; // root legge anche i file senza permessi
    const locked = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'spec/visualspec.layout': '%% visualspec:layout v1\n%% all node Req-1 {"x":1,"y":1}\n',
    });
    const file = join(locked, 'spec/visualspec.layout');
    const { chmodSync } = await import('node:fs');
    chmodSync(file, 0o000);
    try {
      const project = await Project.open(locked);
      expect(project.layoutUnreadable).toBe('EACCES');
      expect(project.layout.warnings.map((w) => [w.kind, w.params, w.path])).toEqual([
        ['file-non-leggibile', { reason: 'EACCES' }, 'spec/visualspec.layout'],
      ]);
      const { updateView } = await import('@visualspec/core');
      expect(() =>
        project.changeLayout((l) =>
          updateView(l, 'requirements', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
        ),
      ).toThrow(LayoutUnreadableError);
    } finally {
      chmodSync(file, 0o644);
    }
    expect(readFileSync(file, 'utf8')).toContain('%% all node Req-1 {"x":1,"y":1}');
  });

  it('riconosce il file senza badare alle maiuscole e scrive in quello', async () => {
    const mixed = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'spec/VisualSpec.layout': '%% visualspec:layout v1\n%% all node Req-1 {"x":1,"y":1}\n',
    });
    const project = await Project.open(mixed);
    expect(project.layout.path).toBe('spec/VisualSpec.layout');
    expect(project.layout.views.get('all')?.nodes.get('Req-1')).toEqual({ x: 1, y: 1 });
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
    ).saved;
    const text = readFileSync(join(mixed, 'spec/VisualSpec.layout'), 'utf8');
    expect(text).toContain('%% all node Req-1 {"x":1,"y":1}');
    expect(text).toContain('%% requirements node Req-1 {"x":0,"y":0}');
  });

  it('scrive le modifiche in attesa di tutti i progetti, anche di uno non più aperto', async () => {
    const first = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 1 - A\n' });
    const project = await Project.open(first);
    const { updateView } = await import('@visualspec/core');
    void project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 3, y: 4 } } }),
    ).saved;
    await Project.flushAll();
    expect(readFileSync(join(first, 'spec/visualspec.layout'), 'utf8')).toContain(
      'Req-1 {"x":3,"y":4}',
    );
  });

  it('dopo la scrittura gli avvisi indicano le righe del file riordinato', async () => {
    const folder = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'spec/visualspec.layout': '%% visualspec:layout v1\n%% riga non valida\n',
    });
    const project = await Project.open(folder);
    expect(project.layout.warnings.map((w) => [w.kind, w.line])).toEqual([
      ['layout-riga-non-valida', 2],
    ]);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 0, y: 0 } } }),
    ).saved;
    // La riga conservata va in fondo, dopo la voce nuova.
    expect(readFileSync(join(folder, 'spec/visualspec.layout'), 'utf8').split('\n')[2]).toBe(
      '%% riga non valida',
    );
    expect(project.layout.warnings.map((w) => [w.kind, w.line])).toEqual([
      ['layout-riga-non-valida', 3],
    ]);
  });

  it('ricorda il numero delle voci orfane finché il layout non cambia', async () => {
    const folder = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'spec/visualspec.layout':
        '%% visualspec:layout v1\n%% requirements node Req-9 {"x":0,"y":0}\n',
    });
    const project = await Project.open(folder);
    expect(project.layoutOrphans).toBe(1);
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-8': { x: 0, y: 0 } } }),
    ).saved;
    expect(project.layoutOrphans).toBe(2);
  });

  it("riconosce come proprie anche le scritture precedenti all'ultima (ADR-008 D2)", async () => {
    const folder = tempFolder({ 'spec/requirements.md': '# R\n\n## Requisito 1 - A\n' });
    const project = await Project.open(folder);
    const file = join(folder, 'spec/visualspec.layout');
    const { updateView } = await import('@visualspec/core');
    await project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 1, y: 1 } } }),
    ).saved;
    const first = readFileSync(file, 'utf8');
    await project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 2, y: 2 } } }),
    ).saved;
    // L'evento della prima scrittura arriva tardi e il file letto è ancora quello: non è un cambiamento esterno.
    writeFileSync(file, first);
    expect(await project.refresh(['spec/visualspec.layout'])).toEqual({
      documents: [],
      layout: false,
      diagrams: [],
      formats: false,
      formatInfo: false,
    });
    expect(project.layout.views.get('requirements')?.nodes.get('Req-1')).toEqual({ x: 2, y: 2 });
    // Un contenuto mai scritto dall'applicazione è un cambiamento esterno.
    writeFileSync(file, '%% visualspec:layout v1\n%% requirements node Req-1 {"x":7,"y":7}\n');
    expect((await project.refresh(['spec/visualspec.layout'])).layout).toBe(true);
    expect(project.layout.views.get('requirements')?.nodes.get('Req-1')).toEqual({ x: 7, y: 7 });
  });

  it('una modifica non ancora scritta resta se il file cambia da fuori nel frattempo (ADR-008 D2)', async () => {
    const folder = tempFolder({
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n\n## Requisito 2 - B\n',
    });
    const project = await Project.open(folder);
    const file = join(folder, 'spec/visualspec.layout');
    const { updateView } = await import('@visualspec/core');
    // La modifica vale in memoria; la scrittura è ancora in attesa quando il file cambia da fuori.
    const { saved } = project.changeLayout((l) =>
      updateView(l, 'requirements', { nodes: { 'Req-1': { x: 1, y: 1 } } }),
    );
    writeFileSync(file, '%% visualspec:layout v1\n%% requirements node Req-2 {"x":5,"y":5}\n');
    expect((await project.refresh(['spec/visualspec.layout'])).layout).toBe(true);
    await saved;
    await project.flush();
    const nodes = project.layout.views.get('requirements')?.nodes;
    expect(nodes?.get('Req-1')).toEqual({ x: 1, y: 1 });
    expect(nodes?.get('Req-2')).toEqual({ x: 5, y: 5 });
    const written = readFileSync(file, 'utf8');
    expect(written).toContain('Req-1 {"x":1,"y":1}');
    expect(written).toContain('Req-2 {"x":5,"y":5}');
  });
});
