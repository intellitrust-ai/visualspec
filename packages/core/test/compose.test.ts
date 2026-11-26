import { describe, expect, it } from 'vitest';
import {
  activeFormats,
  detectFormats,
  elementDetail,
  fileList,
  listingRoots,
  parseSettings,
  projectView,
  readProject,
  renderDocument,
  resolveProject,
  search,
  serializeSettings,
  viewIds,
  type ProjectFile,
} from '../src';
import type { FormatAdapter } from '../src/formats/adapter';
import { architectureCentric } from '../src/formats/architecture-centric';
import { parseDocument } from '../src/kit/parse';
import { projectFiles } from './helpers';

// La composizione dei formati (ADR-012 D3–D5; PLAN-2, tappa 4).

const detect = (files: ProjectFile[], options: Parameters<typeof detectFormats>[1] = {}) => {
  const texts = new Map(files.map((f) => [f.path, f.text]));
  const parse = (p: string) => {
    const text = texts.get(p);
    return text === undefined ? undefined : parseDocument(text);
  };
  return detectFormats({ paths: files.map((f) => f.path), parse }, options);
};
const formatsOf = (d: ReturnType<typeof detect>) =>
  Object.fromEntries(Object.entries(d.categories).map(([c, s]) => [c, s.format]));
const md = (path: string, text = '# T\n'): ProjectFile => ({ path, text });

const ADR = '# ADR 001 - T\n\n- **Stato:** accettato\n\n## Decisioni\n\n### D1 - Uno\n';
const REQ = '# Requisito 1 - T\n- **Priorità:** alta\n';

describe('il riconoscimento dei formati (ADR-012 D4)', () => {
  it('riconosce spec/ come architecture-centric, senza domande', () => {
    const d = detect(
      projectFiles(new URL('../../../', import.meta.url).pathname).filter((f) =>
        f.path.startsWith('spec/'),
      ),
    );
    expect(formatsOf(d)).toEqual({
      specifications: 'architecture-centric',
      'architecture-decisions': 'architecture-centric',
    });
    expect([d.choose, d.warnings, d.categories.specifications.source]).toEqual([
      false,
      [],
      'riconoscimento',
    ]);
  });

  it('OpenSpec per le specifiche e ADR architecture-centric per le decisioni', () => {
    const d = detect(projectFiles(new URL('./formats/mixed', import.meta.url).pathname));
    expect(formatsOf(d)).toEqual({
      specifications: 'openspec',
      'architecture-decisions': 'architecture-centric',
    });
    expect(d.active.map((a) => [a.adapter.id, a.categories])).toEqual([
      ['openspec', ['specifications']],
      ['architecture-centric', ['architecture-decisions']],
    ]);
    expect(d.choose).toBe(false);
  });

  it('con più candidate certe il progetto aspetta la scelta, con le combinazioni possibili', () => {
    const files = [
      md('openspec/specs/auth/spec.md'),
      md('spec/requirements/REQ-1-x.md', REQ),
      md('spec/decisions/ADR-001-x.md', ADR),
    ];
    const d = detect(files);
    expect(d.choose).toBe(true);
    expect(d.active).toEqual([]);
    expect(d.categories.specifications).toEqual({
      candidates: ['architecture-centric', 'openspec'],
    });
    expect(d.choices).toEqual([
      { specifications: 'architecture-centric', 'architecture-decisions': 'architecture-centric' },
      { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' },
    ]);
    // La scelta salvata risolve l'ambiguità, senza avvisi.
    const saved = detect(files, { settings: { specifications: 'openspec' } });
    expect([saved.choose, formatsOf(saved), saved.categories.specifications.source]).toEqual([
      false,
      { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' },
      'impostazioni',
    ]);
    expect(saved.warnings).toEqual([]);
  });

  it('un file NNNN-*.md senza blocco di attributi è solo possibile (ADR-013 D4)', () => {
    const possible = detect([md('decisions/0001-x.md', '# Usare X\n\n## Status\nAccepted\n')]);
    expect(possible.categories['architecture-decisions'].candidates).toEqual([
      'architecture-centric',
    ]);
    const certain = detect([md('decisions/0001-x.md', ADR)]);
    expect(certain.categories['architecture-decisions'].format).toBe('architecture-centric');
    // Un requirements.md senza titoli di requisito non basta.
    expect(detect([md('requirements.md', '# R\n\n## Altro\n')]).categories.specifications).toEqual({
      candidates: [],
      format: 'architecture-centric',
      source: 'predefinito',
    });
  });

  it("una categoria senza candidate è servita dall'altra, o dal primo formato", () => {
    // Solo ADR: anche i requisiti sono architecture-centric, e la loro assenza produce l'avviso di sempre.
    const adrs = [md('decisions/ADR-001-x.md', ADR)];
    expect(detect(adrs).categories.specifications).toEqual({
      candidates: [],
      format: 'architecture-centric',
      source: 'predefinito',
    });
    expect(readProject(adrs).warnings.map((w) => w.kind)).toEqual(['requisiti-mancanti']);
    // Solo OpenSpec: le decisioni architetturali restano vuote, OpenSpec non le serve.
    const os = detect([md('openspec/changes/x/proposal.md')]);
    expect(formatsOf(os)).toEqual({
      specifications: 'openspec',
      'architecture-decisions': undefined,
    });
    // Niente di riconosciuto: il primo formato, come prima del Requisito 20.
    expect(formatsOf(detect([md('note.md')]))).toEqual({
      specifications: 'architecture-centric',
      'architecture-decisions': 'architecture-centric',
    });
  });

  it('le impostazioni non valide producono un avviso e la categoria si riconosce', () => {
    const files = [md('spec/decisions/ADR-001-x.md', ADR)];
    const d = detect(files, { settings: { 'architecture-decisions': 'openspec' } });
    expect(d.warnings).toEqual([
      {
        kind: 'impostazioni-non-valide',
        params: { format: 'openspec' },
        path: 'spec/visualspec.settings',
      },
    ]);
    expect(d.categories['architecture-decisions'].format).toBe('architecture-centric');
    // Un formato salvato diverso da quello che i documenti mostrano resta, con un avviso.
    const other = detect(files.concat(md('spec/requirements/REQ-1-x.md', REQ)), {
      settings: { specifications: 'openspec' },
    });
    expect(other.categories.specifications.format).toBe('openspec');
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
    const after = detect(
      [md('spec/requirements/REQ-1-x.md', REQ), md('openspec/specs/a/spec.md')],
      { current: before.categories },
    );
    expect([after.choose, after.categories.specifications.format]).toEqual([
      false,
      'architecture-centric',
    ]);
    expect(after.warnings.map((w) => w.kind)).toEqual(['formato-diverso']);
    // Una categoria vuota che riceve una sola candidata la attiva.
    const empty = detect([md('openspec/changes/x/proposal.md')]);
    const grown = detect(
      [md('openspec/changes/x/proposal.md'), md('spec/decisions/ADR-001-x.md', ADR)],
      { current: empty.categories },
    );
    expect(formatsOf(grown)).toEqual({
      specifications: 'openspec',
      'architecture-decisions': 'architecture-centric',
    });
    expect(grown.warnings).toEqual([]);
  });

  it('il comando per cambiare i formati propone quelli che riconoscono qualcosa, prima quello in uso', () => {
    const d = detect([
      md('openspec/specs/a/spec.md'),
      md('decisions/0001-x.md', '# X\n'),
      md('requirements.md', '# R\n\n## Requisito 1 - Uno\n'),
    ]);
    expect(d.choose).toBe(true);
    const chosen = detect([md('openspec/specs/a/spec.md'), md('decisions/0001-x.md', '# X\n')], {});
    expect(chosen.choices).toEqual([
      { specifications: 'openspec', 'architecture-decisions': 'architecture-centric' },
    ]);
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
    const choice = { 'architecture-decisions': 'architecture-centric', specifications: 'openspec' };
    const text = serializeSettings(choice);
    expect(text).toBe(
      '{\n  "formats": {\n    "specifications": "openspec",\n    "architecture-decisions": "architecture-centric"\n  }\n}\n',
    );
    expect(parseSettings(text, 'visualspec.settings')).toEqual({ formats: choice, warnings: [] });
    for (const bad of ['{', '[]', '{"formats": 3}', '{"formats": {"specifications": 1}}']) {
      expect(
        parseSettings(bad, 'x').warnings.map((w) => w.kind),
        bad,
      ).toEqual(['impostazioni-non-valide']);
    }
    expect(parseSettings('{}', 'x')).toEqual({ formats: {}, warnings: [] });
  });
});

describe('un progetto con due formati (ADR-012 D3, D5)', () => {
  const files = projectFiles(new URL('./formats/mixed', import.meta.url).pathname);
  const content = readProject(files);
  const project = resolveProject(content);
  const textOf = (path: string) => files.find((f) => f.path === path)!.text!;

  it('ogni file appartiene al formato che lo rivendica; il resto della cartella non si elenca', () => {
    expect(content.files.map((f) => [f.path, f.kind, f.format])).toEqual([
      ['openspec/changes/add-2fa/proposal.md', 'document', 'openspec'],
      ['openspec/changes/add-2fa/specs/auth/spec.md', 'document', 'openspec'],
      ['openspec/changes/add-2fa/tasks.md', 'document', 'openspec'],
      ['openspec/specs/auth/spec.md', 'document', 'openspec'],
      ['spec/decisions/ADR-001-sessioni.md', 'adr-file', 'architecture-centric'],
      ['spec/note.md', 'markdown', undefined],
    ]);
    expect(content.formats).toEqual([
      { id: 'openspec', categories: ['specifications'], root: 'openspec' },
      { id: 'architecture-centric', categories: ['architecture-decisions'], root: 'spec' },
    ]);
    // Le decisioni architetturali da sole non segnalano requisiti mancanti.
    expect(project.warnings).toEqual([]);
  });

  it('i link tra formati sono relazioni o citazioni, nelle due direzioni (Requisito 20.4)', () => {
    const rel = (from: string) =>
      (project.outgoing.get(from) ?? []).map((r) => `${r.type}>${r.to}`);
    expect(rel('ADR-001')).toEqual([
      'satisfies>cap:auth#user-login',
      'satisfies>cap:auth#session-expiry',
      'citation>cap:auth',
    ]);
    expect(rel('ADR-001/D1')).toEqual(['citation>change:add-2fa']);
    expect(rel('cap:auth')).toEqual(['citation>ADR-001']);
    // L'ancora indica la decisione; il link alla nota, che non è di un formato attivo, resta un link a un documento.
    expect(rel('cap:auth#session-expiry')).toEqual(['citation>ADR-001/D1']);
    // Gli altri link restano link a documenti; nessun riferimento non risolto.
    expect(project.unresolved).toEqual([]);
  });

  it('le viste riuniscono i formati: prima la vista d’insieme, poi le raccolte di ciascuno', () => {
    expect(viewIds(project)).toEqual([
      'all',
      'capabilities',
      'changes',
      'decisions',
      'cap:auth',
      'change:add-2fa',
      'change:add-2fa/specs/auth',
      'ADR-001',
    ]);
    const all = projectView(project, 'all')!;
    expect(all.nodes.map((n) => n.id)).toEqual([
      'cap:auth',
      'cap:auth#user-login',
      'cap:auth#session-expiry',
      'change:add-2fa',
      'cap:auth#two-factor-login',
      'ADR-001',
    ]);
    expect(all.links.map((l) => l.key)).toContain('ADR-001>satisfies>cap:auth#user-login');
    // Le opzioni sono ruoli: senza registri, l'ADR e le sue decisioni escono.
    const noAdrs = projectView(project, 'all', { without: ['record'] })!;
    expect(noAdrs.nodes.map((n) => n.id)).not.toContain('ADR-001');
    // Nella vista di una capability, l'ADR che soddisfa i suoi requisiti è un nodo esterno.
    const cap = projectView(project, 'cap:auth')!;
    expect(cap.nodes.filter((n) => n.external).map((n) => [n.id, n.view])).toEqual([
      ['change:add-2fa', 'change:add-2fa'],
      ['ADR-001', 'ADR-001'],
    ]);
    // La vista delle decisioni non comprende le decisioni di design di OpenSpec.
    expect(
      projectView(project, 'decisions')!
        .nodes.filter((n) => !n.external)
        .map((n) => n.id),
    ).toEqual(['ADR-001', 'ADR-001/D1']);
  });

  it("l'elenco dei file ha una radice per cartella, e le raccolte dei due formati", () => {
    const list = fileList(project);
    expect(list.roots).toEqual(['spec', 'openspec']);
    expect(list.views).toEqual(['all', 'capabilities', 'changes', 'decisions']);
    expect(
      Object.fromEntries(Object.entries(list.collections).map(([v, c]) => [v, c!.label.it])),
    ).toEqual({
      capabilities: 'Capability',
      changes: 'Change',
      decisions: 'Decisioni',
    });
  });

  it('il dettaglio indica il formato; la ricerca e la vista documento attraversano i formati', () => {
    const d = elementDetail(project, 'ADR-001', textOf('spec/decisions/ADR-001-sessioni.md'))!;
    expect(d.format.name).toBe('architecture-centric');
    expect(d.attributes.find((a) => a.name === 'Soddisfa')!.html).toContain(
      'data-ref="cap:auth#user-login"',
    );
    const r = elementDetail(project, 'cap:auth#user-login', textOf('openspec/specs/auth/spec.md'))!;
    expect([r.format.name, r.incoming.map((x) => `${x.type}<${x.element.id}`)]).toEqual([
      'OpenSpec',
      ['modifies<change:add-2fa', 'satisfies<ADR-001'],
    ]);
    expect(search(project, 'login').map((x) => x.id)).toContain('cap:auth#user-login');
    expect(search(project, 'adr 1').map((x) => x.id)[0]).toBe('ADR-001');
    // Un documento qualsiasi in spec/: gli identificatori architecture-centric e i link verso OpenSpec.
    const note = renderDocument(project, 'spec/note.md', textOf('spec/note.md'))!.html;
    expect(note).toContain('data-ref="ADR-001"');
    expect(note).toContain('data-ref="cap:auth#user-login"');
    const spec = renderDocument(
      project,
      'openspec/specs/auth/spec.md',
      textOf('openspec/specs/auth/spec.md'),
    )!;
    expect(spec.html).toContain('data-ref="ADR-001"');
  });

  it('un formato attivo per una sola categoria non rivendica i file dell’altra (ADR-013 D3)', () => {
    const mixed = [
      md('requirements.md', '# R\n\n## Requisito 1 - Uno\n'),
      md('decisions/ADR-001-x.md', ADR),
      md('openspec/specs/a/spec.md'),
    ];
    const p = readProject(
      mixed,
      activeFormats({
        specifications: 'openspec',
        'architecture-decisions': 'architecture-centric',
      }),
    );
    expect(p.files.map((f) => [f.path, f.kind])).toEqual([
      ['decisions/ADR-001-x.md', 'adr-file'],
      ['openspec/specs/a/spec.md', 'document'],
      ['requirements.md', 'markdown'],
    ]);
  });

  it('un file rivendicato da due formati è del primo; un identificatore ripetuto vale una volta', () => {
    const copy: FormatAdapter = {
      ...architectureCentric,
      id: 'copia',
      categories: ['architecture-decisions'],
    };
    const p = readProject(
      [md('decisions/ADR-001-x.md', ADR)],
      [
        { adapter: architectureCentric, categories: ['specifications', 'architecture-decisions'] },
        { adapter: copy, categories: ['architecture-decisions'] },
      ],
    );
    expect(p.warnings.map((w) => [w.kind, w.params])).toEqual([
      ['file-di-due-formati', { first: 'architecture-centric', second: 'copia' }],
      ['requisiti-mancanti', {}],
      // La copia non ha documenti suoi.
      ['adr-mancanti', {}],
    ]);
    const elsewhere: FormatAdapter = { ...copy, root: () => 'altro' };
    const q = readProject(
      [md('decisions/ADR-001-x.md', ADR), md('altro/decisions/ADR-001-y.md', ADR)],
      [
        { adapter: architectureCentric, categories: ['specifications', 'architecture-decisions'] },
        { adapter: elsewhere, categories: ['architecture-decisions'] },
      ],
    );
    expect(q.warnings.map((w) => [w.kind, w.path, w.element])).toEqual([
      ['requisiti-mancanti', '', undefined],
      ['elemento-duplicato', 'altro/decisions/ADR-001-y.md', 'ADR-001'],
      ['elemento-duplicato', 'altro/decisions/ADR-001-y.md', 'ADR-001/D1'],
    ]);
  });
});

describe('un progetto OpenSpec aperto dalla sua cartella openspec/ (ADR-014 D1)', () => {
  const full = projectFiles(new URL('./formats/openspec', import.meta.url).pathname);
  const inner = full
    .filter((f) => f.path.startsWith('openspec/'))
    .map((f) => ({ ...f, path: f.path.slice('openspec/'.length) }));

  it('si riconosce senza la cartella, e si legge come dal progetto', () => {
    expect(formatsOf(detect(inner))).toEqual({ specifications: 'openspec' });
    const outer = resolveProject(readProject(full));
    const p = resolveProject(readProject(inner));
    expect(p.content.formats.find((f) => f.id === 'openspec')!.root).toBe('');
    expect([...p.elements.keys()]).toEqual([...outer.elements.keys()]);
    const rel = (r: { from: string; type: string; to: string }) => `${r.from} ${r.type} ${r.to}`;
    expect(p.relations.map(rel)).toEqual(outer.relations.map(rel));
    expect(p.unresolved).toEqual(outer.unresolved);
    expect(p.warnings.map((w) => w.kind)).toEqual(outer.warnings.map((w) => w.kind));
    expect(viewIds(p)).toEqual(viewIds(outer));
  });

  it('dal progetto stesso, serve un documento del formato, non basta una cartella changes/ o specs/', () => {
    expect(formatsOf(detect([md('changes/2026.md'), md('specs/notes.md')]))).toEqual({
      specifications: 'architecture-centric',
      'architecture-decisions': 'architecture-centric',
    });
    expect(formatsOf(detect([md('changes/x/proposal.md')])).specifications).toBe('openspec');
    // Con una cartella delle specifiche i documenti di OpenSpec stanno in `openspec/`.
    expect(formatsOf(detect([md('spec/changes/x/proposal.md')]))).toEqual({
      specifications: 'architecture-centric',
      'architecture-decisions': 'architecture-centric',
    });
  });
});
