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

// The choice of the project's format (ADR-012 D4; PLAN-3, stage 2).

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

describe('format detection (ADR-012 D4)', () => {
  it('recognises spec/ as architecture-centric, without questions', () => {
    const d = detect(
      projectFiles(new URL('../../../', import.meta.url).pathname).filter((f) =>
        f.path.startsWith('spec/'),
      ),
    );
    expect(d.format).toEqual({
      id: 'architecture-centric',
      source: 'detection',
      candidates: ['architecture-centric'],
      choose: false,
      choices: ['architecture-centric'],
    });
    expect([d.adapter, d.warnings]).toEqual([architectureCentric, []]);
  });

  it('with several certain candidates the project waits for the choice, without being read', () => {
    const { detection: d, content } = detectAndRead(AMBIGUOUS);
    expect(d.format).toEqual({
      candidates: ['architecture-centric', 'openspec'],
      choose: true,
      choices: ['architecture-centric', 'openspec'],
    });
    expect([d.adapter, content.format, content.elements.size]).toEqual([undefined, undefined, 0]);
    // No format claims the files while the choice is awaited.
    expect(content.files.filter((f) => f.kind !== 'markdown')).toEqual([]);
    // The saved choice resolves the ambiguity, without warnings.
    const saved = detect(AMBIGUOUS, { settings: 'openspec' });
    expect([saved.format.choose, saved.format.id, saved.format.source, saved.warnings]).toEqual([
      false,
      'openspec',
      'settings',
      [],
    ]);
  });

  it('an NNNN-*.md file without an attribute block is only possible (ADR-013 D4)', () => {
    const possible = detect([md('decisions/0001-x.md', '# Usare X\n\n## Status\nAccepted\n')]);
    expect(possible.format).toMatchObject({
      id: 'architecture-centric',
      source: 'detection',
      candidates: ['architecture-centric'],
    });
    // A possible one does not make the client ask if there is a certain one.
    const both = detect([md('decisions/0001-x.md', '# X\n'), md('openspec/specs/a/spec.md')]);
    expect(both.format).toMatchObject({ id: 'openspec', candidates: ['openspec'], choose: false });
    // A requirements.md without requirement headings is not enough.
    expect(detect([md('requirements.md', '# R\n\n## Altro\n')]).format).toMatchObject({
      id: 'architecture-centric',
      source: 'default',
      candidates: [],
    });
  });

  it('without candidates the first format applies, with its missing-element warnings', () => {
    expect(detect([md('note.md')]).format).toMatchObject({
      id: 'architecture-centric',
      source: 'default',
      choices: [],
    });
    expect(readProject([md('note.md')]).warnings.map((w) => w.kind)).toEqual([
      'missing-requirements',
      'missing-adrs',
    ]);
    // Only ADRs: the format is certain, and a requirement is missing.
    const adrs = [md('decisions/ADR-001-x.md', ADR)];
    expect(detect(adrs).format.source).toBe('detection');
    expect(readProject(adrs).warnings.map((w) => w.kind)).toEqual(['missing-requirements']);
  });

  it('invalid settings produce a warning and the format is detected', () => {
    const files = [md('spec/decisions/ADR-001-x.md', ADR)];
    const d = detect(files, { settings: 'sconosciuto' });
    expect(d.warnings).toEqual([
      {
        kind: 'invalid-settings',
        params: { format: 'sconosciuto' },
        path: 'visualspec.settings',
      },
    ]);
    // The path of the file as the project sees it, if the reader knows it (ADR-001 D1).
    expect(
      detect(files, { settings: 'sconosciuto', settingsFile: '../visualspec.settings' }).warnings[0]
        ?.path,
    ).toBe('../visualspec.settings');
    expect(d.format.id).toBe('architecture-centric');
    // A saved format different from the one the documents show stays, with a warning.
    const other = detect(files, { settings: 'openspec' });
    expect([other.format.id, other.adapter]).toEqual(['openspec', openspec]);
    expect(other.warnings).toEqual([
      {
        kind: 'format-mismatch',
        params: { format: 'openspec', saved: true, candidates: ['architecture-centric'] },
        path: '',
      },
    ]);
  });

  it('during a refresh a new candidate does not replace the format in use, but reports it', () => {
    const before = detect([md('spec/requirements/REQ-1-x.md', REQ)]);
    const after = detect(AMBIGUOUS, { current: before.format });
    expect([after.format.choose, after.format.id]).toEqual([false, 'architecture-centric']);
    expect(after.warnings).toEqual([
      {
        kind: 'format-mismatch',
        params: {
          format: 'architecture-centric',
          saved: false,
          candidates: ['architecture-centric', 'openspec'],
        },
        path: '',
      },
    ]);
    // A project without recognised documents takes the first candidate that appears.
    const empty = detect([md('spec/note.md')]);
    const grown = detect([md('spec/note.md'), md('openspec/changes/x/proposal.md')], {
      current: empty.format,
    });
    expect([grown.format.id, grown.format.source, grown.warnings]).toEqual([
      'openspec',
      'detection',
      [],
    ]);
  });

  it('the command to change the format offers those that recognise something, the one in use first', () => {
    const d = detect([md('openspec/specs/a/spec.md'), md('decisions/0001-x.md', '# X\n')]);
    expect(d.format.choices).toEqual(['openspec', 'architecture-centric']);
  });
});

describe('the folders and the settings file', () => {
  it('lists the spec folder and those of the adapters', () => {
    expect(listingRoots(['spec', 'openspec', 'src'])).toEqual({
      specRoot: 'spec',
      roots: ['spec', 'openspec'],
    });
    expect(listingRoots(['openspec', 'src'])).toEqual({ specRoot: '', roots: [''] });
    expect(listingRoots(['spec'])).toEqual({ specRoot: 'spec', roots: ['spec'] });
    // Opened from the `openspec/` folder: the documents are in the project itself.
    expect(listingRoots(['specs', 'changes'])).toEqual({ specRoot: '', roots: [''] });
  });

  it('reads and writes visualspec.settings deterministically', () => {
    const text = serializeSettings({ format: 'openspec' });
    expect(text).toBe('{\n  "format": "openspec"\n}\n');
    const both = serializeSettings({ folder: 'docs/specifiche', format: 'openspec' });
    expect(both).toBe('{\n  "format": "openspec",\n  "folder": "docs/specifiche"\n}\n');
    expect(parseSettings(both, 'x')).toEqual({
      format: 'openspec',
      folder: 'docs/specifiche',
      warnings: [],
    });
    // A folder outside the project is invalid; the format is not.
    for (const folder of ['/etc', '../altro', 'a//b', './a', 'a\\b', 3]) {
      expect(parseSettings(JSON.stringify({ format: 'openspec', folder }), 'x')).toEqual({
        format: 'openspec',
        warnings: [{ kind: 'invalid-settings', params: {}, path: 'x' }],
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
      ).toEqual(['invalid-settings']);
    }
    expect(parseSettings('{}', 'x')).toEqual({ warnings: [] });
  });
});

describe('a project read with a format (ADR-012 D4)', () => {
  it('lists only the format folder', () => {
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

  it('a link to a file the format does not recognise stays a link to a document', () => {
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

describe('an OpenSpec project opened from its openspec/ folder (ADR-014 D1)', () => {
  const full = projectFiles(new URL('./formats/openspec', import.meta.url).pathname);
  const inner = full
    .filter((f) => f.path.startsWith('openspec/'))
    .map((f) => ({ ...f, path: f.path.slice('openspec/'.length) }));

  it('is recognised without the folder, and read as from the project', () => {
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

  it('from the project itself, a document of the format is needed, a changes/ or specs/ folder is not enough', () => {
    expect(detect([md('changes/2026.md'), md('specs/notes.md')]).format).toMatchObject({
      id: 'architecture-centric',
      source: 'default',
    });
    expect(detect([md('changes/x/proposal.md')]).format.id).toBe('openspec');
    // With a spec folder the OpenSpec documents are in `openspec/`.
    expect(detect([md('spec/changes/x/proposal.md')]).format.id).toBe('architecture-centric');
  });
});
