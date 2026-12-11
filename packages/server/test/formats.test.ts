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

// The project formats in the server (Requirement 20.3; ADR-012 D4): detection, choice and visualspec.settings.

const ADR = '# ADR 001 - Sessioni\n\n- **Stato:** accettato\n\n## Decisioni\n\n### D1 - Cookie\n';
const REQ = '# Requisito 1 - Accesso\n- **Priorità:** alta\n';
const SPEC = '# Auth\n\n## Requirements\n\n### Requirement: User login\nThe system SHALL.\n';

/** A project with OpenSpec and architecture-centric requirements together: detection is ambiguous. */
const ambiguous = () =>
  tempFolder({
    'openspec/specs/auth/spec.md': SPEC,
    'spec/requirements/REQ-1-accesso.md': REQ,
    'spec/decisions/ADR-001-sessioni.md': ADR,
  });

const ids = (p: Project) => [...p.resolved.elements.keys()];

describe('the project format (ADR-012 D4)', () => {
  it('lists the spec folder and those of the formats, for detection', async () => {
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

  it('an OpenSpec project opens without questions and without writing the settings; spec/ is not seen', async () => {
    const root = tempFolder({ 'openspec/specs/auth/spec.md': SPEC, 'spec/note.md': '# Note\n' });
    const p = await Project.open(root);
    expect([p.choosing, p.format.id, p.format.source]).toEqual([false, 'openspec', 'detection']);
    expect(ids(p)).toEqual(['cap:auth', 'cap:auth#user-login']);
    const list = fileList(p.resolved);
    expect([list.root, list.files.map((f) => f.path)]).toEqual([
      'openspec',
      ['openspec/specs/auth/spec.md'],
    ]);
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(false);
  });

  it('with an ambiguous detection the project waits for the choice, which is saved and counts at reopening', async () => {
    const root = ambiguous();
    const p = await Project.open(root);
    expect([p.choosing, ids(p)]).toEqual([true, []]);
    expect(p.format.choices).toEqual(['architecture-centric', 'openspec']);
    await p.chooseFormat('openspec');
    const file = join(root, 'visualspec.settings');
    const text = readFileSync(file, 'utf8');
    expect(JSON.parse(text)).toEqual({ format: 'openspec' });
    expect([p.choosing, ids(p)]).toEqual([false, ['cap:auth', 'cap:auth#user-login']]);
    // The notice of its own write changes nothing.
    expect((await p.refresh(['visualspec.settings'])).formats).toBe(false);

    const again = await Project.open(root);
    expect([again.choosing, again.format.id, again.format.source, again.format.candidates]).toEqual(
      [false, 'openspec', 'settings', ['architecture-centric', 'openspec']],
    );
    expect(readFileSync(file, 'utf8')).toBe(text);
  });

  it('while the project waits for the choice, a changed document does not replace it', async () => {
    const root = ambiguous();
    const p = await Project.open(root);
    writeFileSync(join(root, 'spec', 'note.md'), '# Note\n');
    const change = await p.refresh(['spec/note.md']);
    expect([change.formats, p.choosing, ids(p)]).toEqual([false, true, []]);
    // Without the ambiguity, the project opens by itself.
    rmSync(join(root, 'openspec'), { recursive: true });
    expect((await p.refresh(['openspec/specs/auth/spec.md'])).formats).toBe(true);
    expect([p.choosing, ids(p)]).toEqual([false, ['Req-1', 'ADR-001', 'ADR-001/D1']]);
  });

  it('a spec/ folder without documents is the spec folder (format-archcentric.md, section 1)', async () => {
    const root = tempFolder({ 'spec/helper_spec.rb': '', 'openspec/specs/auth/spec.md': SPEC });
    const p = await Project.open(root);
    expect(p.resolved.content.specRoot).toBe('spec');
    expect(p.layout.path).toBe('visualspec.layout');
    await p.chooseFormat('openspec');
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(true);
    const again = await Project.open(root);
    expect(again.format.source).toBe('settings');
  });

  it('rejects an unknown format', async () => {
    const p = await Project.open(ambiguous());
    await expect(p.chooseFormat('none')).rejects.toThrow(/Invalid format/);
  });

  it('hand-written settings count, also changed while the project is open, and invalid ones are reported', async () => {
    const root = ambiguous();
    const file = join(root, 'visualspec.settings');
    writeFileSync(file, '{ "format": "architecture-centric" }');
    const p = await Project.open(root);
    expect([p.choosing, ids(p)]).toEqual([false, ['Req-1', 'ADR-001', 'ADR-001/D1']]);

    writeFileSync(file, '{ "format": "openspec" }');
    const changed = await p.refresh(['visualspec.settings']);
    expect(changed.formats).toBe(true);
    expect(ids(p)).toEqual(['cap:auth', 'cap:auth#user-login']);

    // The form with one format per category is invalid: detection is ambiguous, and the client asks again.
    writeFileSync(file, '{ "formats": { "specifications": "openspec" } }');
    await p.refresh(['visualspec.settings']);
    expect(p.choosing).toBe(true);
    expect(p.formatWarnings).toEqual([
      { kind: 'invalid-settings', params: {}, path: 'visualspec.settings' },
    ]);

    writeFileSync(file, '{ not JSON');
    await p.refresh(['visualspec.settings']);
    expect(p.formatWarnings.map((w) => w.kind)).toEqual(['invalid-settings']);

    rmSync(file);
    await p.refresh(['visualspec.settings']);
    expect([p.choosing, p.formatWarnings]).toEqual([true, []]);
  });

  it('a settings file without a format does not forget the format in use; an empty format is reported', async () => {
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
    expect(p.formatWarnings.map((w) => w.kind)).toContain('invalid-settings');
  });

  it('a new diagram of an OpenSpec project is in the format folder and is listed', async () => {
    const root = tempFolder({ 'openspec/specs/auth/spec.md': SPEC });
    const p = await Project.open(root);
    await expect(p.createDiagram('modello.mermaid')).rejects.toThrow(/Invalid path/);
    await p.createDiagram('openspec/modello.mermaid');
    await p.refresh(['openspec/modello.mermaid']);
    expect(fileList(p.resolved).files.map((f) => f.path)).toContain('openspec/modello.mermaid');
    expect(await p.readDiagram('openspec/modello.mermaid')).toMatchObject({
      path: 'openspec/modello.mermaid',
    });
  });

  it('a format appearing during a refresh does not replace the one in use, but is reported', async () => {
    const root = tempFolder({ 'spec/requirements/REQ-1-accesso.md': REQ });
    const p = await Project.open(root);
    const nested = join(root, 'openspec', 'specs', 'auth');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'spec.md'), SPEC);
    const change = await p.refresh(['openspec/specs/auth/spec.md']);
    expect(change.formats).toBe(false);
    // The tabs reread the project, for the candidates and the new formats to offer.
    expect(change.formatInfo).toBe(true);
    expect([p.format.id, p.format.choices]).toEqual([
      'architecture-centric',
      ['architecture-centric', 'openspec'],
    ]);
    expect(p.formatWarnings.map((w) => [w.kind, w.params])).toEqual([
      [
        'format-mismatch',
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

  it('saves the choice and answers with the project', async () => {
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
    const unknown = await put({ format: 'nessuno' });
    expect(unknown.status).toBe(400);
    expect(JSON.parse(unknown.body)).toEqual({ error: 'invalid-format' });
    expect((await put({})).status).toBe(400);
    expect((await put({ formats: { specifications: 'openspec' } })).status).toBe(400);
    const res = await put({ format: 'openspec' });
    expect(res.status).toBe(200);
    const after = JSON.parse(res.body) as ProjectInfo;
    expect([after.format?.choose, after.format?.id, after.format?.source]).toEqual([
      false,
      'openspec',
      'settings',
    ]);
    expect((await call(started.port, '/api/format', { headers })).status).toBe(405);
  });
});

describe('PUT /api/documents and GET /api/project/folders (ADR-012 D4)', () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((ok) => (server ? server.close(() => ok()) : ok())));

  it('lists the project folders, saves the chosen folder and reopens the project', async () => {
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
    const outside = await put({ folder: '../outside' });
    expect(outside.status).toBe(400);
    expect(JSON.parse(outside.body)).toEqual({ error: 'invalid-folder' });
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
