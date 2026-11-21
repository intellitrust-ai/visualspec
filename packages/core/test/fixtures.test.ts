import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  allWarnings,
  createMarkdown,
  projectView,
  readProject,
  resolveProject,
  type Element,
} from '../src';
import { projectFiles, repoRoot } from './helpers';

// I documenti di spec/ seguono il formato che definiscono e sono il primo insieme di casi di prova (ADR-006 D5).
const spec = readProject(projectFiles(repoRoot).filter((f) => f.path.startsWith('spec/')));
const els = [...spec.elements.values()];
const of = (kind: Element['kind']) => els.filter((e) => e.kind === kind);

describe('i documenti di spec/', () => {
  it('si leggono senza avvisi', () => {
    expect(allWarnings(spec)).toEqual([]);
  });

  it('contengono gli elementi attesi', () => {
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
    expect(of('plan').map((p) => p.id)).toEqual(['PLAN-1', 'PLAN-2']);
    // Ogni ADR di spec/ usa le sottosezioni ### Dn: tante decisioni quante sottosezioni.
    for (const f of spec.files.filter((x) => x.kind === 'adr-file')) {
      const text = readFileSync(join(repoRoot, f.path), 'utf8');
      const adr = els.find((e) => e.path === f.path && e.kind === 'adr')!;
      expect([adr.id, (adr as { decisions: string[] }).decisions.length]).toEqual([
        adr.id,
        text.match(/^### D\d/gm)!.length,
      ]);
    }
  });

  it('il risultato della lettura non cambia senza che lo si voglia (test di non regressione)', () => {
    // Se i documenti di spec/ cambiano, aggiornare con: npx vitest run -u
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

describe('le viste di spec/', () => {
  const resolved = resolveProject(spec);

  it('si risolvono senza avvisi: ogni riferimento indica un elemento esistente', () => {
    expect(resolved.warnings).toEqual([]);
  });

  it('non cambiano senza che lo si voglia (test di non regressione)', () => {
    // Le viste di ADR-004 e di PLAN-1, con le citazioni. Se i documenti cambiano: npx vitest run -u
    const summary = (id: string) => {
      const v = projectView(resolved, id, { citations: true })!;
      return {
        nodes: v.nodes.map((n) => (n.external ? `(${n.id})` : n.id)),
        links: v.links.map(
          (l) =>
            l.key +
            (l.count > 1 ? ` x${l.count}` : '') +
            (l.decisions ? ` [${l.decisions.join(' ')}]` : '') +
            (l.descendants ? ` +${l.descendants}` : ''),
        ),
      };
    };
    expect({ 'ADR-004': summary('ADR-004'), 'PLAN-1': summary('PLAN-1') }).toMatchSnapshot();
  });
});

/** Gli esempi di documento della proposal: un paragrafo "File `percorso`:" seguito da un blocco di codice. */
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

describe('gli esempi della proposal', () => {
  const examples = proposalExamples();
  const project = readProject(examples);

  it('sono stati trovati', () => {
    expect(examples.map((e) => e.path)).toEqual([
      'spec/requirements.md',
      'spec/adr/ADR-001-autenticazione.md',
      'spec/adr/ADR-002-autenticazione-due-fattori.md',
    ]);
  });

  it('sono conformi al formato e si leggono senza avvisi', () => {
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
