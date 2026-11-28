import type { Language } from '@visualspec/protocol';
import { describe, expect, it } from 'vitest';
import { ADAPTERS, readProject, resolveProject, statusOf } from '../src';
import { projectFiles } from './helpers';

// Le descrizioni dei formati (ADR-012 D3; PLAN-3, tappa 3): ogni termine in ogni lingua, e ogni identificatore che
// un formato produce è spiegato dalla sua descrizione.

const LANGUAGES: Language[] = ['it', 'en'];
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe.each(ADAPTERS.map((a) => [a.id, a] as const))('la descrizione di %s', (_id, adapter) => {
  it('ha gli stessi identificatori in ogni lingua, e un testo per ognuno', () => {
    const [it_, en] = LANGUAGES.map((l) => adapter.describe(l));
    for (const key of ['types', 'relationTypes', 'statuses', 'attributes'] as const) {
      expect(ids(en![key])).toEqual(ids(it_![key]));
    }
    expect(Object.keys(en!.warnings)).toEqual(Object.keys(it_!.warnings));
    for (const d of [it_!, en!]) {
      for (const t of d.types) expect([t.label, t.plural].every(Boolean)).toBe(true);
      for (const r of [...d.relationTypes, ...d.statuses]) expect(r.label).toBeTruthy();
      for (const a of d.attributes) {
        expect(a.label).toBeTruthy();
        for (const v of a.values) expect(v.label).toBeTruthy();
      }
      for (const w of Object.values(d.warnings)) expect(w).toBeTruthy();
    }
  });

  it('i tipi contenuti sono tipi del formato', () => {
    const d = adapter.describe('en');
    const types = new Set(ids(d.types));
    for (const t of d.types) for (const c of t.contains ?? []) expect(types).toContain(c.type);
    for (const a of d.attributes) for (const t of a.types) expect(types).toContain(t);
  });
});

describe('i progetti di prova usano solo termini della descrizione', () => {
  const root = new URL('../../../', import.meta.url).pathname;
  const cases = [
    ['architecture-centric', projectFiles(root).filter((f) => f.path.startsWith('spec/'))],
    ['openspec', projectFiles(new URL('./formats/openspec', import.meta.url).pathname)],
    // Un progetto con le anomalie del formato (e2e): ogni avviso del formato vi compare.
    [
      'architecture-centric',
      projectFiles(new URL('../../../e2e/avvisi', import.meta.url).pathname),
    ],
  ] as const;
  it.each(cases)('%s', (id, files) => {
    const adapter = ADAPTERS.find((a) => a.id === id)!;
    const d = adapter.describe('en');
    const project = resolveProject(readProject([...files], adapter));
    const types = new Set(ids(d.types));
    const statuses = new Set(ids(d.statuses));
    const relations = new Set(ids(d.relationTypes));
    for (const e of project.elements.values()) {
      expect(types, e.id).toContain(e.type);
      const status = statusOf(project, e);
      if (status) expect(statuses, e.id).toContain(status);
      for (const [a, v] of Object.entries(e.values ?? {})) {
        expect(ids(d.attributes.find((x) => x.id === a)!.values)).toContain(v);
      }
    }
    // Ogni avviso proprio del formato ha il suo testo nella descrizione, con i parametri che usa.
    for (const w of project.warnings) {
      if (!w.format) continue;
      const text = d.warnings[w.kind];
      expect(text, w.kind).toBeDefined();
      const template = typeof text === 'string' ? text : text!.texts[String(w.params[text!.by])];
      expect(template, w.kind).toBeDefined();
      for (const [, name] of template!.matchAll(/\{(\w+)\}/g))
        expect(w.params).toHaveProperty(name!);
    }
    for (const r of project.relations) {
      // Un tipo che il formato non riconosce porta il nome scritto.
      if (r.kind === 'typed')
        expect(relations.has(r.type) || r.label !== undefined, r.type).toBe(true);
    }
  });
});
