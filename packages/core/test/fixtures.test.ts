import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  allWarnings,
  createMarkdown,
  elementDetail,
  fileList,
  projectView,
  readProject,
  resolveProject,
  search,
  viewIds,
  viewOf,
} from '../src';
import { ac, type AcKind, type AdrElement } from '../src/formats/architecture-centric/types';
import { projectFiles, repoRoot } from './helpers';

// The documents of spec/ follow the format they define and are the first set of test cases (ADR-006 D5).
const spec = readProject(projectFiles(repoRoot).filter((f) => f.path.startsWith('spec/')));
const els = [...spec.elements.values()];
const of = (kind: AcKind) => els.filter((e) => ac(e).kind === kind);

describe('the documents of spec/', () => {
  it('read without warnings', () => {
    expect(allWarnings(spec)).toEqual([]);
  });

  it('contain the expected elements', () => {
    const requirements = spec.files
      .filter((f) => f.kind === 'requirement-file')
      .map(
        (f) => readFileSync(join(repoRoot, f.path), 'utf8').match(/^#{1,2} Requisito /gm)!.length,
      )
      .reduce((a, b) => a + b, 0);
    expect(of('requirement')).toHaveLength(requirements);
    expect(of('adr').map((a) => a.id)).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(
        (n) => `ADR-${String(n).padStart(3, '0')}`,
      ),
    );
    expect(of('plan').map((p) => p.id)).toEqual(['PLAN-1', 'PLAN-2', 'PLAN-3']);
    // Every ADR of spec/ uses ### Dn subsections: as many decisions as subsections.
    for (const f of spec.files.filter((x) => x.kind === 'adr-file')) {
      const text = readFileSync(join(repoRoot, f.path), 'utf8');
      const adr = els.find((e) => e.path === f.path && ac(e).kind === 'adr')!;
      expect([adr.id, (adr as AdrElement).decisions.length]).toEqual([
        adr.id,
        text.match(/^### D\d/gm)!.length,
      ]);
    }
  });

  it('the reading result does not change unintentionally (regression test)', () => {
    // If the documents of spec/ change, update with: npx vitest run -u
    const summary = els.map((e) => ({
      id: e.id,
      title: e.title,
      line: e.line,
      ...('status' in e && e.status ? { status: e.status } : {}),
      ...('parent' in e && e.parent ? { parent: e.parent } : {}),
      attributes: e.attributes.map(
        (a) =>
          `${a.name}: ${a.references.map((r) => r.target + (r.subtree ? '.*' : '')).join(', ')}`,
      ),
      citations: e.references.map((r) => r.target),
    }));
    expect(summary).toMatchSnapshot();
  });
});

describe('the views of spec/', () => {
  const resolved = resolveProject(spec);

  it('resolve without warnings: every reference points to an existing element', () => {
    expect(resolved.warnings).toEqual([]);
  });

  it('do not change unintentionally (regression test)', () => {
    // The views of ADR-004 and PLAN-1, with the citations. If the documents change: npx vitest run -u
    const summary = (id: string) => {
      const v = projectView(resolved, id, { citations: true })!;
      return {
        nodes: v.nodes.map((n) => (n.external ? `(${n.id})` : n.id)),
        links: v.links.map(
          (l) =>
            l.key +
            (l.count > 1 ? ` x${l.count}` : '') +
            (l.parts ? ` [${l.parts.join(' ')}]` : '') +
            (l.descendants ? ` +${l.descendants}` : ''),
        ),
      };
    };
    expect({ 'ADR-004': summary('ADR-004'), 'PLAN-1': summary('PLAN-1') }).toMatchSnapshot();
  });
});

// PLAN-2 safety net (stage 0): the responses the server builds from the core, on the documents of spec/. Stages 1 and
// 2 moved the code behind the adapters without changing behaviour: these expected results may change only for new
// fields. If the documents of spec/ change: npx vitest run -u
describe('the responses on spec/ (PLAN-2 safety net)', () => {
  const resolved = resolveProject(spec);
  const text = (path: string) => readFileSync(join(repoRoot, path), 'utf8');

  it('the list of views does not change', () => {
    expect(viewIds(resolved)).toMatchSnapshot();
  });

  it('the view holding each element does not change', () => {
    expect(Object.fromEntries(els.map((e) => [e.id, viewOf(resolved, e)]))).toMatchSnapshot();
  });

  it('every view does not change', () => {
    // All the views with the default options, plus the overview with the citations.
    const summary = (id: string, options = {}) => {
      const v = projectView(resolved, id, options)!;
      return {
        nodes: v.nodes.map((n) => (n.external ? `(${n.id})` : n.id)),
        links: v.links.map(
          (l) =>
            l.key +
            (l.count > 1 ? ` x${l.count}` : '') +
            (l.parts ? ` [${l.parts.join(' ')}]` : '') +
            (l.descendants ? ` +${l.descendants}` : ''),
        ),
      };
    };
    expect({
      ...Object.fromEntries(viewIds(resolved).map((id) => [id, summary(id)])),
      'all, with citations': summary('all', { citations: true }),
    }).toMatchSnapshot();
  });

  it('the file list does not change', () => {
    expect(fileList(resolved)).toMatchSnapshot();
  });

  it('the detail of an element of every type does not change', () => {
    // Elements of accepted or implemented documents, which rarely change; each with relations in both directions.
    const ids = ['Req-4', 'Req-4.3', 'ADR-004', 'ADR-004/D3', 'PLAN-1'];
    expect(ids.map((id) => [id, kindOf(id)])).toEqual([
      ['Req-4', 'requirement'],
      ['Req-4.3', 'requirement'],
      ['ADR-004', 'adr'],
      ['ADR-004/D3', 'decision'],
      ['PLAN-1', 'plan'],
    ]);
    expect(
      Object.fromEntries(
        ids.map((id) => [id, elementDetail(resolved, id, text(resolved.elements.get(id)!.path))]),
      ),
    ).toMatchSnapshot();
  });

  it('the search does not change', () => {
    // By identifier, by title and in the text.
    const queries = [
      'adr 4',
      'requisito 4.3',
      'Req-20.*',
      'layout',
      'diagrammi archyne',
      'websocket',
    ];
    expect(Object.fromEntries(queries.map((q) => [q, search(resolved, q, 20)]))).toMatchSnapshot();
  });

  function kindOf(id: string) {
    const e = resolved.elements.get(id);
    return e && ac(e).kind;
  }
});

/** The document examples of the proposal: a paragraph "File `path`:" followed by a code block. */
function proposalExamples(): { path: string; text: string }[] {
  const tokens = createMarkdown().parse(
    readFileSync(join(repoRoot, 'spec/proposal.md'), 'utf8'),
    {},
  );
  const out: { path: string; text: string }[] = [];
  tokens.forEach((t, i) => {
    const m = t.type === 'inline' ? /^File `([^`]+)`/.exec(t.content) : null;
    const fence = tokens.slice(i + 1, i + 4).find((x) => x.type === 'fence');
    if (m && fence) out.push({ path: m[1]!, text: fence.content });
  });
  return out;
}

describe('the examples of the proposal', () => {
  const examples = proposalExamples();
  const project = readProject(examples);

  it('were found', () => {
    expect(examples.map((e) => e.path)).toEqual([
      'spec/requirements.md',
      'spec/adr/ADR-001-autenticazione.md',
      'spec/adr/ADR-002-autenticazione-due-fattori.md',
    ]);
  });

  it('conform to the format and read without warnings', () => {
    expect(allWarnings(project)).toEqual([]);
    expect([...project.elements.keys()]).toEqual([
      'Req-1',
      'Req-1.2',
      'Req-2',
      'ADR-001',
      'ADR-001/D1',
      'ADR-002',
      'ADR-002/D1',
      'ADR-002/D2',
      'ADR-002/D3',
    ]);
    expect(
      project.elements
        .get('ADR-002')!
        .attributes.find((a) => a.name === 'Presuppone')!
        .references.map((r) => r.target),
    ).toEqual(['ADR-001']);
  });
});
