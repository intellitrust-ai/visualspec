import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { fileList } from '@visualspec/core';
import type { ProjectInfo } from '@visualspec/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppState } from '../src/http/api';
import { startServer } from '../src/http/server';
import { listFiles } from '../src/project/fs';
import { Project } from '../src/project/project';
import { call, tempFolder } from './helpers';

// I formati del progetto nel server (Requisito 20.3; ADR-012 D4): riconoscimento, scelta e visualspec.settings.

const ADR = '# ADR 001 - Sessioni\n\n- **Stato:** accettato\n\n## Decisioni\n\n### D1 - Cookie\n';
const REQ = '# Requisito 1 - Accesso\n- **Priorità:** alta\n';
const SPEC = '# Auth\n\n## Requirements\n\n### Requirement: User login\nThe system SHALL.\n';

/** Un progetto con OpenSpec e requisiti architecture-centric insieme: il riconoscimento è ambiguo. */
const ambiguous = () =>
  tempFolder({
    'openspec/specs/auth/spec.md': SPEC,
    'spec/requirements/REQ-1-accesso.md': REQ,
    'spec/decisions/ADR-001-sessioni.md': ADR,
  });

const ids = (p: Project) => [...p.resolved.elements.keys()];

describe('il formato del progetto (ADR-012 D4)', () => {
  it('elenca la cartella delle specifiche e quelle dei formati, per il riconoscimento', async () => {
    const root = tempFolder({
      'spec/a.md': '# A\n',
      'openspec/specs/x/spec.md': SPEC,
      'src/b.md': '# B\n',
      'README.md': '# R\n',
    });
    expect((await listFiles(root)).map((f) => f.path)).toEqual([
      'openspec/specs/x/spec.md',
      'spec/a.md',
    ]);
  });

  it('un progetto OpenSpec si apre senza domande e senza scrivere le impostazioni; spec/ non si vede', async () => {
    const root = tempFolder({ 'openspec/specs/auth/spec.md': SPEC, 'spec/note.md': '# Note\n' });
    const p = await Project.open(root);
    expect([p.choosing, p.format.id, p.format.source]).toEqual([
      false,
      'openspec',
      'riconoscimento',
    ]);
    expect(ids(p)).toEqual(['cap:auth', 'cap:auth#user-login']);
    const list = fileList(p.resolved);
    expect([list.root, list.files.map((f) => f.path)]).toEqual([
      'openspec',
      ['openspec/specs/auth/spec.md'],
    ]);
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(false);
  });

  it('con un riconoscimento ambiguo il progetto aspetta la scelta, che si salva e vale alla riapertura', async () => {
    const root = ambiguous();
    const p = await Project.open(root);
    expect([p.choosing, ids(p)]).toEqual([true, []]);
    expect(p.format.choices).toEqual(['architecture-centric', 'openspec']);
    await p.chooseFormat('openspec');
    const file = join(root, 'visualspec.settings');
    const text = readFileSync(file, 'utf8');
    expect(JSON.parse(text)).toEqual({ format: 'openspec' });
    expect([p.choosing, ids(p)]).toEqual([false, ['cap:auth', 'cap:auth#user-login']]);
    // La notifica della propria scrittura non cambia niente.
    expect((await p.refresh(['visualspec.settings'])).formats).toBe(false);

    const again = await Project.open(root);
    expect([again.choosing, again.format.id, again.format.source, again.format.candidates]).toEqual(
      [false, 'openspec', 'impostazioni', ['architecture-centric', 'openspec']],
    );
    expect(readFileSync(file, 'utf8')).toBe(text);
  });

  it('mentre il progetto aspetta la scelta, un documento cambiato non la sostituisce', async () => {
    const root = ambiguous();
    const p = await Project.open(root);
    writeFileSync(join(root, 'spec', 'note.md'), '# Note\n');
    const change = await p.refresh(['spec/note.md']);
    expect([change.formats, p.choosing, ids(p)]).toEqual([false, true, []]);
    // Tolta l'ambiguità, il progetto si apre da solo.
    rmSync(join(root, 'openspec'), { recursive: true });
    expect((await p.refresh(['openspec/specs/auth/spec.md'])).formats).toBe(true);
    expect([p.choosing, ids(p)]).toEqual([false, ['Req-1', 'ADR-001', 'ADR-001/D1']]);
  });

  it('una cartella spec/ senza documenti è la cartella delle specifiche (format-archcentric.md, sezione 1)', async () => {
    const root = tempFolder({ 'spec/helper_spec.rb': '', 'openspec/specs/auth/spec.md': SPEC });
    const p = await Project.open(root);
    expect(p.resolved.content.specRoot).toBe('spec');
    expect(p.layout.path).toBe('visualspec.layout');
    await p.chooseFormat('openspec');
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(true);
    const again = await Project.open(root);
    expect(again.format.source).toBe('impostazioni');
  });

  it('rifiuta un formato sconosciuto', async () => {
    const p = await Project.open(ambiguous());
    await expect(p.chooseFormat('nessuno')).rejects.toThrow(/Formato non valido/);
  });

  it('le impostazioni scritte a mano valgono, anche cambiate a progetto aperto, e quelle non valide si segnalano', async () => {
    const root = ambiguous();
    const file = join(root, 'visualspec.settings');
    writeFileSync(file, '{ "format": "architecture-centric" }');
    const p = await Project.open(root);
    expect([p.choosing, ids(p)]).toEqual([false, ['Req-1', 'ADR-001', 'ADR-001/D1']]);

    writeFileSync(file, '{ "format": "openspec" }');
    const changed = await p.refresh(['visualspec.settings']);
    expect(changed.formats).toBe(true);
    expect(ids(p)).toEqual(['cap:auth', 'cap:auth#user-login']);

    // La forma con un formato per categoria non vale: il riconoscimento è ambiguo, e si chiede di nuovo.
    writeFileSync(file, '{ "formats": { "specifications": "openspec" } }');
    await p.refresh(['visualspec.settings']);
    expect(p.choosing).toBe(true);
    expect(p.formatWarnings).toEqual([
      { kind: 'impostazioni-non-valide', params: {}, path: 'visualspec.settings' },
    ]);

    writeFileSync(file, '{ non è JSON');
    await p.refresh(['visualspec.settings']);
    expect(p.formatWarnings.map((w) => w.kind)).toEqual(['impostazioni-non-valide']);

    rmSync(file);
    await p.refresh(['visualspec.settings']);
    expect([p.choosing, p.formatWarnings]).toEqual([true, []]);
  });

  it('un file delle impostazioni senza formato non fa dimenticare il formato in uso; un formato vuoto si segnala', async () => {
    const root = tempFolder({
      'spec/requirements/REQ-1-accesso.md': REQ,
      'visualspec.settings': '{}',
    });
    const p = await Project.open(root);
    const nested = join(root, 'openspec', 'specs', 'auth');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'spec.md'), SPEC);
    await p.refresh(['openspec/specs/auth/spec.md']);
    expect([p.choosing, p.format.id]).toEqual([false, 'architecture-centric']);

    writeFileSync(join(root, 'visualspec.settings'), '{ "format": "" }');
    await p.refresh(['visualspec.settings']);
    expect(p.formatWarnings.map((w) => w.kind)).toContain('impostazioni-non-valide');
  });

  it('un diagramma nuovo di un progetto OpenSpec sta nella cartella del formato e si elenca', async () => {
    const root = tempFolder({ 'openspec/specs/auth/spec.md': SPEC });
    const p = await Project.open(root);
    await expect(p.createDiagram('modello.mermaid')).rejects.toThrow(/Percorso non valido/);
    await p.createDiagram('openspec/modello.mermaid');
    await p.refresh(['openspec/modello.mermaid']);
    expect(fileList(p.resolved).files.map((f) => f.path)).toContain('openspec/modello.mermaid');
    expect(await p.readDiagram('openspec/modello.mermaid')).toMatchObject({
      path: 'openspec/modello.mermaid',
    });
  });

  it("un formato che compare durante l'aggiornamento non sostituisce quello in uso, ma lo segnala", async () => {
    const root = tempFolder({ 'spec/requirements/REQ-1-accesso.md': REQ });
    const p = await Project.open(root);
    const nested = join(root, 'openspec', 'specs', 'auth');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'spec.md'), SPEC);
    const change = await p.refresh(['openspec/specs/auth/spec.md']);
    expect(change.formats).toBe(false);
    // Le schede rileggono il progetto, per le candidate e i formati nuovi da proporre.
    expect(change.formatInfo).toBe(true);
    expect([p.format.id, p.format.choices]).toEqual([
      'architecture-centric',
      ['architecture-centric', 'openspec'],
    ]);
    expect(p.formatWarnings.map((w) => [w.kind, w.params])).toEqual([
      [
        'formato-diverso',
        {
          format: 'architecture-centric',
          saved: false,
          candidates: ['architecture-centric', 'openspec'],
        },
      ],
    ]);
  });
});

describe('PUT /api/format', () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((ok) => (server ? server.close(() => ok()) : ok())));

  it('salva la scelta e risponde con il progetto', async () => {
    const root = ambiguous();
    const state: AppState = { version: '1', project: await Project.open(root), cwd: root };
    const started = await startServer({ token: 't', publicDir: undefined, state }, 0);
    server = started.server;
    const headers = {
      cookie: `visualspec-token-${started.port}=t`,
      'content-type': 'application/json',
    };
    const info = await call(started.port, '/api/project', { headers });
    expect((JSON.parse(info.body) as ProjectInfo).format?.choose).toBe(true);
    const put = (body: unknown) =>
      call(started.port, '/api/format', { method: 'PUT', headers, body: JSON.stringify(body) });
    expect((await put({ format: 'nessuno' })).status).toBe(400);
    expect((await put({})).status).toBe(400);
    expect((await put({ formats: { specifications: 'openspec' } })).status).toBe(400);
    const res = await put({ format: 'openspec' });
    expect(res.status).toBe(200);
    const after = JSON.parse(res.body) as ProjectInfo;
    expect([after.format?.choose, after.format?.id, after.format?.source]).toEqual([
      false,
      'openspec',
      'impostazioni',
    ]);
    expect((await call(started.port, '/api/format', { headers })).status).toBe(405);
  });
});

describe('PUT /api/documents e GET /api/project/folders (ADR-012 D4)', () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((ok) => (server ? server.close(() => ok()) : ok())));

  it('elenca le cartelle del progetto, salva la cartella scelta e riapre il progetto', async () => {
    const root = tempFolder({
      'README.md': '# Progetto\n',
      'docs/specifiche/requirements/REQ-1-accesso.md': REQ,
      'node_modules/x/a.md': '# X\n',
    });
    const state: AppState = { version: '1', project: await Project.open(root), cwd: root };
    const started = await startServer({ token: 't', publicDir: undefined, state }, 0);
    server = started.server;
    const headers = {
      cookie: `visualspec-token-${started.port}=t`,
      'content-type': 'application/json',
    };
    const info = JSON.parse(
      (await call(started.port, '/api/project', { headers })).body,
    ) as ProjectInfo;
    expect(info.chooseDocuments).toBe(true);
    const list = (path: string) =>
      call(started.port, `/api/project/folders?path=${encodeURIComponent(path)}`, { headers });
    expect(JSON.parse((await list('')).body)).toEqual({ path: '', folders: ['docs'] });
    expect(JSON.parse((await list('docs')).body)).toEqual({
      path: 'docs',
      folders: ['specifiche'],
    });
    for (const bad of ['..', '../..', 'node_modules', 'manca'])
      expect((await list(bad)).status).toBe(404);

    const put = (body: unknown) =>
      call(started.port, '/api/documents', { method: 'PUT', headers, body: JSON.stringify(body) });
    expect((await put({})).status).toBe(400);
    expect((await put({ folder: '../fuori' })).status).toBe(400);
    const res = await put({ folder: 'docs/specifiche' });
    expect(res.status).toBe(200);
    const after = JSON.parse(res.body) as ProjectInfo;
    expect([after.chooseDocuments, after.folder, after.subfolder]).toEqual([
      undefined,
      root,
      'docs/specifiche',
    ]);
    expect(ids(state.project!)).toEqual(['Req-1']);
    expect((await call(started.port, '/api/documents', { headers })).status).toBe(405);
  });
});
