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

// I documenti di spec/ seguono il formato che definiscono e sono il primo insieme di casi di prova (ADR-006 D5).
const spec = readProject(projectFiles(repoRoot).filter((f) => f.path.startsWith('spec/')));
const els = [...spec.elements.values()];
const of = (kind: AcKind) => els.filter((e) => ac(e).kind === kind);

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
    expect(of('plan').map((p) => p.id)).toEqual(['PLAN-1', 'PLAN-2', 'PLAN-3']);
    // Ogni ADR di spec/ usa le sottosezioni ### Dn: tante decisioni quante sottosezioni.
    for (const f of spec.files.filter((x) => x.kind === 'adr-file')) {
      const text = readFileSync(join(repoRoot, f.path), 'utf8');
      const adr = els.find((e) => e.path === f.path && ac(e).kind === 'adr')!;
      expect([adr.id, (adr as AdrElement).decisions.length]).toEqual([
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

// Rete di sicurezza di PLAN-2 (tappa 0): le risposte che il server costruisce dal nucleo, sui documenti di spec/. Le
// tappe 1 e 2 spostano il codice dietro gli adattatori senza cambiare comportamento: questi risultati attesi possono
// cambiare solo per i campi nuovi. Se cambiano i documenti di spec/: npx vitest run -u
describe('le risposte su spec/ (rete di sicurezza di PLAN-2)', () => {
  const resolved = resolveProject(spec);
  const text = (path: string) => readFileSync(join(repoRoot, path), 'utf8');

  it("l'elenco delle viste non cambia", () => {
    expect(viewIds(resolved)).toMatchSnapshot();
  });

  it('la vista che contiene ogni elemento non cambia', () => {
    expect(Object.fromEntries(els.map((e) => [e.id, viewOf(resolved, e)]))).toMatchSnapshot();
  });

  it('ogni vista non cambia', () => {
    // Tutte le viste con le opzioni predefinite, più la vista d'insieme con le citazioni.
    const summary = (id: string, options = {}) => {
      const v = projectView(resolved, id, options)!;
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
    expect({
      ...Object.fromEntries(viewIds(resolved).map((id) => [id, summary(id)])),
      'all, con le citazioni': summary('all', { citations: true }),
    }).toMatchSnapshot();
  });

  it("l'elenco dei file non cambia", () => {
    expect(fileList(resolved)).toMatchSnapshot();
  });

  it('il dettaglio di un elemento di ogni tipo non cambia', () => {
    // Elementi di documenti accettati o implementati, che cambiano di rado; ognuno con relazioni in entrambe le
    // direzioni.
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

  it('la ricerca non cambia', () => {
    // Per identificatore, per titolo e nel testo.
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
