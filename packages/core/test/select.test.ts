import { describe, expect, it } from 'vitest';
import {
  architectureCentric,
  detectAndRead,
  detectFormat,
  fileList,
  listingRoots,
  parseSettings,
  readProject,
  resolveProject,
  serializeSettings,
  viewIds,
  type ProjectFile,
} from '../src';
import { openspec } from '../src/formats/openspec';
import { parseDocument } from '../src/kit/parse';
import { projectFiles } from './helpers';

// La scelta del formato del progetto (ADR-012 D4; PLAN-3, tappa 2).

const detect = (files: ProjectFile[], options: Parameters<typeof detectFormat>[1] = {}) => {
  const texts = new Map(files.map((f) => [f.path, f.text]));
  const parse = (p: string) => {
    const text = texts.get(p);
    return text === undefined ? undefined : parseDocument(text);
  };
  return detectFormat({ paths: files.map((f) => f.path), parse }, options);
};
const md = (path: string, text = '# T\n'): ProjectFile => ({ path, text });

const ADR = '# ADR 001 - T\n\n- **Stato:** accettato\n\n## Decisioni\n\n### D1 - Uno\n';
const REQ = '# Requisito 1 - T\n- **Priorità:** alta\n';
const AMBIGUOUS = [
  md(
    'openspec/specs/auth/spec.md',
    '# auth\n\n## Requirements\n\n### Requirement: Login\nIl sistema DEVE.\n',
  ),
  md('spec/requirements/REQ-1-x.md', REQ),
  md('spec/decisions/ADR-001-x.md', ADR),
];

describe('il riconoscimento del formato (ADR-012 D4)', () => {
  it('riconosce spec/ come architecture-centric, senza domande', () => {
    const d = detect(
      projectFiles(new URL('../../../', import.meta.url).pathname).filter((f) =>
        f.path.startsWith('spec/'),
      ),
    );
    expect(d.format).toEqual({
      id: 'architecture-centric',
      source: 'riconoscimento',
      candidates: ['architecture-centric'],
      choose: false,
      choices: ['architecture-centric'],
    });
    expect([d.adapter, d.warnings]).toEqual([architectureCentric, []]);
  });

  it('con più candidate certe il progetto aspetta la scelta, senza essere letto', () => {
    const { detection: d, content } = detectAndRead(AMBIGUOUS);
    expect(d.format).toEqual({
      candidates: ['architecture-centric', 'openspec'],
      choose: true,
      choices: ['architecture-centric', 'openspec'],
    });
    expect([d.adapter, content.format, content.elements.size]).toEqual([undefined, undefined, 0]);
    // Nessun formato rivendica i file mentre si aspetta la scelta.
    expect(content.files.filter((f) => f.kind !== 'markdown')).toEqual([]);
    // La scelta salvata risolve l'ambiguità, senza avvisi.
    const saved = detect(AMBIGUOUS, { settings: 'openspec' });
    expect([saved.format.choose, saved.format.id, saved.format.source, saved.warnings]).toEqual([
      false,
      'openspec',
      'impostazioni',
      [],
    ]);
  });

  it('un file NNNN-*.md senza blocco di attributi è solo possibile (ADR-013 D4)', () => {
    const possible = detect([md('decisions/0001-x.md', '# Usare X\n\n## Status\nAccepted\n')]);
    expect(possible.format).toMatchObject({
      id: 'architecture-centric',
      source: 'riconoscimento',
      candidates: ['architecture-centric'],
    });
    // Un possibile non fa chiedere se c'è un certo.
    const both = detect([md('decisions/0001-x.md', '# X\n'), md('openspec/specs/a/spec.md')]);
    expect(both.format).toMatchObject({ id: 'openspec', candidates: ['openspec'], choose: false });
    // Un requirements.md senza titoli di requisito non basta.
    expect(detect([md('requirements.md', '# R\n\n## Altro\n')]).format).toMatchObject({
      id: 'architecture-centric',
      source: 'predefinito',
      candidates: [],
    });
  });

  it('senza candidate vale il primo formato, con i suoi avvisi di assenza', () => {
    expect(detect([md('note.md')]).format).toMatchObject({
      id: 'architecture-centric',
      source: 'predefinito',
      choices: [],
    });
    expect(readProject([md('note.md')]).warnings.map((w) => w.kind)).toEqual([
      'requisiti-mancanti',
      'adr-mancanti',
    ]);
    // Solo ADR: il formato è certo, e manca un requisito.
    const adrs = [md('decisions/ADR-001-x.md', ADR)];
    expect(detect(adrs).format.source).toBe('riconoscimento');
    expect(readProject(adrs).warnings.map((w) => w.kind)).toEqual(['requisiti-mancanti']);
  });

  it('le impostazioni non valide producono un avviso e il formato si riconosce', () => {
    const files = [md('spec/decisions/ADR-001-x.md', ADR)];
    const d = detect(files, { settings: 'sconosciuto' });
    expect(d.warnings).toEqual([
      {
        kind: 'impostazioni-non-valide',
        params: { format: 'sconosciuto' },
        path: 'visualspec.settings',
      },
    ]);
    // Il percorso del file come lo vede il progetto, se chi legge lo conosce (ADR-001 D1).
    expect(
      detect(files, { settings: 'sconosciuto', settingsFile: '../visualspec.settings' }).warnings[0]
        ?.path,
    ).toBe('../visualspec.settings');
    expect(d.format.id).toBe('architecture-centric');
    // Un formato salvato diverso da quello che i documenti mostrano resta, con un avviso.
    const other = detect(files, { settings: 'openspec' });
    expect([other.format.id, other.adapter]).toEqual(['openspec', openspec]);
    expect(other.warnings).toEqual([
      {
        kind: 'formato-diverso',
        params: { format: 'openspec', saved: true, candidates: ['architecture-centric'] },
        path: '',
      },
    ]);
  });

  it('durante un aggiornamento una candidata nuova non sostituisce il formato in uso, ma lo segnala', () => {
    const before = detect([md('spec/requirements/REQ-1-x.md', REQ)]);
    const after = detect(AMBIGUOUS, { current: before.format });
    expect([after.format.choose, after.format.id]).toEqual([false, 'architecture-centric']);
    expect(after.warnings).toEqual([
      {
        kind: 'formato-diverso',
        params: {
          format: 'architecture-centric',
          saved: false,
          candidates: ['architecture-centric', 'openspec'],
        },
        path: '',
      },
    ]);
    // Un progetto senza documenti riconosciuti prende la prima candidata che compare.
    const empty = detect([md('spec/note.md')]);
    const grown = detect([md('spec/note.md'), md('openspec/changes/x/proposal.md')], {
      current: empty.format,
    });
    expect([grown.format.id, grown.format.source, grown.warnings]).toEqual([
      'openspec',
      'riconoscimento',
      [],
    ]);
  });

  it('il comando per cambiare il formato propone quelli che riconoscono qualcosa, prima quello in uso', () => {
    const d = detect([md('openspec/specs/a/spec.md'), md('decisions/0001-x.md', '# X\n')]);
    expect(d.format.choices).toEqual(['openspec', 'architecture-centric']);
  });
});

describe('le cartelle e il file delle impostazioni', () => {
  it('elenca la cartella delle specifiche e quelle degli adattatori', () => {
    expect(listingRoots(['spec', 'openspec', 'src'])).toEqual({
      specRoot: 'spec',
      roots: ['spec', 'openspec'],
    });
    expect(listingRoots(['openspec', 'src'])).toEqual({ specRoot: '', roots: [''] });
    expect(listingRoots(['spec'])).toEqual({ specRoot: 'spec', roots: ['spec'] });
    // Aperto dalla cartella `openspec/`: i documenti stanno nel progetto stesso.
    expect(listingRoots(['specs', 'changes'])).toEqual({ specRoot: '', roots: [''] });
  });

  it('legge e scrive visualspec.settings in modo deterministico', () => {
    const text = serializeSettings({ format: 'openspec' });
    expect(text).toBe('{\n  "format": "openspec"\n}\n');
    const both = serializeSettings({ folder: 'docs/specifiche', format: 'openspec' });
    expect(both).toBe('{\n  "format": "openspec",\n  "folder": "docs/specifiche"\n}\n');
    expect(parseSettings(both, 'x')).toEqual({
      format: 'openspec',
      folder: 'docs/specifiche',
      warnings: [],
    });
    // Una cartella fuori dal progetto non vale; il formato sì.
    for (const folder of ['/etc', '../altro', 'a//b', './a', 'a\\b', 3]) {
      expect(parseSettings(JSON.stringify({ format: 'openspec', folder }), 'x')).toEqual({
        format: 'openspec',
        warnings: [{ kind: 'impostazioni-non-valide', params: {}, path: 'x' }],
      });
    }
    expect(parseSettings(text, 'visualspec.settings')).toEqual({
      format: 'openspec',
      warnings: [],
    });
    const old = '{"formats": {"specifications": "openspec", "adrs": "architecture-centric"}}';
    for (const bad of ['{', '[]', '{"format": 3}', old]) {
      expect(
        parseSettings(bad, 'x').warnings.map((w) => w.kind),
        bad,
      ).toEqual(['impostazioni-non-valide']);
    }
    expect(parseSettings('{}', 'x')).toEqual({ warnings: [] });
  });
});

describe('un progetto letto con un formato (ADR-012 D4)', () => {
  it('elenca solo la cartella del formato', () => {
    const files = [...AMBIGUOUS, md('spec/note.md')];
    const os = readProject(files, openspec);
    expect(os.files.map((f) => [f.path, f.kind])).toEqual([
      ['openspec/specs/auth/spec.md', 'document'],
    ]);
    expect(os.format).toEqual({ id: 'openspec', root: 'openspec' });
    expect(fileList(resolveProject(os)).root).toBe('openspec');
    const ac = readProject(files, architectureCentric);
    expect(ac.files.map((f) => f.path)).toEqual([
      'spec/decisions/ADR-001-x.md',
      'spec/note.md',
      'spec/requirements/REQ-1-x.md',
    ]);
    expect(viewIds(resolveProject(ac))).toContain('ADR-001');
  });

  it('un link a un file che il formato non riconosce resta un link a un documento', () => {
    const files = [
      md(
        'openspec/specs/auth/spec.md',
        '# auth\n\nVedi [ADR](../../../spec/decisions/ADR-001-x.md).\n\n## Requirements\n\n### Requirement: Login\nIl sistema DEVE.\n',
      ),
      md('spec/decisions/ADR-001-x.md', ADR),
    ];
    const p = resolveProject(readProject(files, openspec));
    expect([p.relations, p.unresolved]).toEqual([[], []]);
  });
});

describe('un progetto OpenSpec aperto dalla sua cartella openspec/ (ADR-014 D1)', () => {
  const full = projectFiles(new URL('./formats/openspec', import.meta.url).pathname);
  const inner = full
    .filter((f) => f.path.startsWith('openspec/'))
    .map((f) => ({ ...f, path: f.path.slice('openspec/'.length) }));

  it('si riconosce senza la cartella, e si legge come dal progetto', () => {
    expect(detect(inner).format.id).toBe('openspec');
    const outer = resolveProject(readProject(full));
    const p = resolveProject(readProject(inner));
    expect(p.content.format).toEqual({ id: 'openspec', root: '' });
    expect([...p.elements.keys()]).toEqual([...outer.elements.keys()]);
    const rel = (r: { from: string; type: string; to: string }) => `${r.from} ${r.type} ${r.to}`;
    expect(p.relations.map(rel)).toEqual(outer.relations.map(rel));
    expect(p.unresolved).toEqual(outer.unresolved);
    expect(p.warnings.map((w) => w.kind)).toEqual(outer.warnings.map((w) => w.kind));
    expect(viewIds(p)).toEqual(viewIds(outer));
  });

  it('dal progetto stesso, serve un documento del formato, non basta una cartella changes/ o specs/', () => {
    expect(detect([md('changes/2026.md'), md('specs/notes.md')]).format).toMatchObject({
      id: 'architecture-centric',
      source: 'predefinito',
    });
    expect(detect([md('changes/x/proposal.md')]).format.id).toBe('openspec');
    // Con una cartella delle specifiche i documenti di OpenSpec stanno in `openspec/`.
    expect(detect([md('spec/changes/x/proposal.md')]).format.id).toBe('architecture-centric');
  });
});
