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

describe('i formati del progetto (ADR-012 D4)', () => {
  it('elenca la cartella delle specifiche e quelle dei formati', async () => {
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

  it('un progetto misto si apre senza domande e senza scrivere le impostazioni', async () => {
    const root = tempFolder({
      'openspec/specs/auth/spec.md': SPEC,
      'spec/decisions/ADR-001-sessioni.md': ADR.replace(
        '- **Stato:** accettato',
        '- **Stato:** accettato\n- **Soddisfa:** [login](../../openspec/specs/auth/spec.md#user-login)',
      ),
    });
    const p = await Project.open(root);
    expect(p.choosing).toBe(false);
    expect(p.formats.categories.specifications.format).toBe('openspec');
    expect(p.resolved.outgoing.get('ADR-001')?.map((r) => r.to)).toEqual(['cap:auth#user-login']);
    expect(fileList(p.resolved).roots).toEqual(['spec', 'openspec']);
    expect(existsSync(join(root, 'spec', 'visualspec.settings'))).toBe(false);
  });

  it('con un riconoscimento ambiguo il progetto aspetta la scelta, che si salva e vale alla riapertura', async () => {
    const root = ambiguous();
    const p = await Project.open(root);
    expect([p.choosing, ids(p)]).toEqual([true, []]);
    expect(p.formats.choices).toEqual([
      { specifications: 'architecture-centric', 'architecture-decisions': 'architecture-centric' },
      { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' },
    ]);
    await p.chooseFormats({
      specifications: 'openspec',
      'architecture-decisions': 'architecture-centric',
    });
    const file = join(root, 'spec', 'visualspec.settings');
    const text = readFileSync(file, 'utf8');
    expect(JSON.parse(text)).toEqual({
      formats: { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' },
    });
    expect([p.choosing, ids(p)]).toEqual([
      false,
      ['cap:auth', 'cap:auth#user-login', 'ADR-001', 'ADR-001/D1'],
    ]);
    // La notifica della propria scrittura non cambia niente.
    expect((await p.refresh(['spec/visualspec.settings'])).formats).toBe(false);

    const again = await Project.open(root);
    expect([again.choosing, again.formats.categories.specifications]).toEqual([
      false,
      {
        format: 'openspec',
        source: 'impostazioni',
        candidates: ['architecture-centric', 'openspec'],
      },
    ]);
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
    expect(p.layout.path).toBe('spec/visualspec.layout');
    await p.chooseFormats({ specifications: 'openspec' });
    expect(existsSync(join(root, 'spec', 'visualspec.settings'))).toBe(true);
    const again = await Project.open(root);
    expect(again.formats.categories.specifications.source).toBe('impostazioni');
  });

  it('rifiuta un formato che non serve la categoria', async () => {
    const p = await Project.open(ambiguous());
    await expect(p.chooseFormats({ 'architecture-decisions': 'openspec' })).rejects.toThrow(
      /Formato non valido/,
    );
  });

  it('le impostazioni scritte a mano valgono, anche cambiate a progetto aperto, e quelle non valide si segnalano', async () => {
    const root = ambiguous();
    const file = join(root, 'spec', 'visualspec.settings');
    writeFileSync(file, '{ "formats": { "specifications": "architecture-centric" } }');
    const p = await Project.open(root);
    expect([p.choosing, ids(p)]).toEqual([false, ['Req-1', 'ADR-001', 'ADR-001/D1']]);

    writeFileSync(file, '{ "formats": { "specifications": "openspec" } }');
    const changed = await p.refresh(['spec/visualspec.settings']);
    expect(changed.formats).toBe(true);
    expect(ids(p)).toEqual(['cap:auth', 'cap:auth#user-login', 'ADR-001', 'ADR-001/D1']);

    writeFileSync(file, '{ non è JSON');
    await p.refresh(['spec/visualspec.settings']);
    // Il file non dice più niente: il riconoscimento ripartito è ambiguo, e si chiede di nuovo.
    expect(p.choosing).toBe(true);
    expect(p.formatWarnings).toEqual([
      { kind: 'impostazioni-non-valide', params: {}, path: 'spec/visualspec.settings' },
    ]);

    rmSync(file);
    await p.refresh(['spec/visualspec.settings']);
    expect([p.choosing, p.formatWarnings]).toEqual([true, []]);
  });

  it("un formato che compare durante l'aggiornamento non sostituisce quello in uso, ma lo segnala", async () => {
    const root = tempFolder({ 'spec/requirements/REQ-1-accesso.md': REQ });
    const p = await Project.open(root);
    const nested = join(root, 'openspec', 'specs', 'auth');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'spec.md'), SPEC);
    const change = await p.refresh(['openspec/specs/auth/spec.md']);
    expect(change.formats).toBe(false);
    // Le schede rileggono il progetto, per le candidate e le combinazioni nuove.
    expect(change.formatInfo).toBe(true);
    expect(p.formats.categories.specifications.format).toBe('architecture-centric');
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

describe('PUT /api/formats', () => {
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
    expect((JSON.parse(info.body) as ProjectInfo).formats?.choose).toBe(true);
    const put = (body: unknown) =>
      call(started.port, '/api/formats', { method: 'PUT', headers, body: JSON.stringify(body) });
    expect((await put({ formats: { specifications: 'nessuno' } })).status).toBe(400);
    expect((await put({})).status).toBe(400);
    const res = await put({ formats: { specifications: 'openspec' } });
    expect(res.status).toBe(200);
    const after = JSON.parse(res.body) as ProjectInfo;
    expect([after.formats?.choose, after.formats?.categories.specifications.source]).toEqual([
      false,
      'impostazioni',
    ]);
    expect((await call(started.port, '/api/formats', { headers })).status).toBe(405);
  });
});
