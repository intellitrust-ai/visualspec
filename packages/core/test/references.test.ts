import { describe, expect, it } from 'vitest';
import { createMarkdown, linkTarget } from '../src';
import { scannerOf, type RefContext } from '../src/formats/architecture-centric/references';
import { inlineReferences as scanInline } from '../src/kit/inline';
import type { Token } from 'markdown-it';

/** The references of an inline token according to the architecture-centric format, in context `ctx`. */
const inlineReferences = (inline: Token, ctx: RefContext) => scanInline(inline, scannerOf(ctx));

const md = createMarkdown();
const inAdr: RefContext = { fileKind: 'adr-file', adr: 34 };

/** References of the first paragraph of `text`. */
function refs(text: string, ctx: RefContext = inAdr) {
  const inline = md.parse(text, {}).find((t) => t.type === 'inline')!;
  return inlineReferences(inline, ctx).map(
    (r) => (r.subtree ? `${r.target}.*` : r.target) + (r.form === 'link' ? '@link' : ''),
  );
}

describe('identifiers in the text (format-archcentric.md, section 6.2)', () => {
  it('recognises all forms, case-insensitively', () => {
    expect(refs('Req-1.2, requisito 3, Requirement 4 e REQ-001.02')).toEqual([
      'Req-1.2',
      'Req-3',
      'Req-4',
      'Req-1.2',
    ]);
    expect(refs('ADR-1, ADR 0016 e adr-002')).toEqual(['ADR-001', 'ADR-016', 'ADR-002']);
    expect(refs('ADR-0034/D2, ADR-0034 D18')).toEqual(['ADR-034/D2', 'ADR-034/D18']);
    expect(refs('PLAN-1, Piano 2, Plan 3')).toEqual(['PLAN-1', 'PLAN-2', 'PLAN-3']);
  });

  it('a bare `Dn` is always a decision of the same ADR, also after an identifier', () => {
    expect(refs('vedi D3')).toEqual(['ADR-034/D3']);
    expect(refs('ADR-0018 D10, D17')).toEqual(['ADR-018/D10', 'ADR-034/D17']);
    expect(refs('vedi D3', { fileKind: 'requirements' })).toEqual([]);
  });

  it('a decision number can have a letter, only if no other letter follows', () => {
    expect(refs('ADR-0034/D5b, ADR-2 D5B, vedi D5b.')).toEqual([
      'ADR-034/D5b',
      'ADR-002/D5b',
      'ADR-034/D5b',
    ]);
    expect(refs('vedi D5bis')).toEqual(['ADR-034/D5']);
    expect(linkTarget('#d5b', inAdr)).toBe('ADR-034/D5b');
    expect(linkTarget('decisions.md#adr-034-d5b', inAdr)).toBe('ADR-034/D5b');
  });

  it('does not recognise the plural or inline code', () => {
    expect(refs('Requisiti 1.1 e 1.2')).toEqual([]);
    expect(refs('`D11` del piano e `0016`, ma Req-5')).toEqual(['Req-5']);
  });

  it('a final full stop is not part of the number', () => {
    expect(refs('come dice il Requisito 3.')).toEqual(['Req-3']);
  });

  it('a reference can span a line break', () => {
    expect(refs('come deciso in ADR-004\nD3, il server scrive')).toEqual(['ADR-004/D3']);
  });

  it('the text of a link is not interpreted, the target counts', () => {
    expect(refs('[Req-9](../requirements.md#req-5)')).toEqual(['Req-5@link']);
    expect(refs('[vedi](https://example.com/ADR-001-x.md)')).toEqual([]);
  });

  it('marks `Req-N.*` as a subtree', () => {
    expect(refs('Req-4.*, Req-5')).toEqual(['Req-4.*', 'Req-5']);
  });

  it('ignores addresses written out in the text', () => {
    expect(refs('Vedi https://example.com/adr-12/req-4 e Req-5')).toEqual(['Req-5']);
  });

  it('gives the line of every reference', () => {
    const inline = md
      .parse('Testo\n\nprima riga\nseconda Req-2\nterza Req-3', {})
      .filter((t) => t.type === 'inline')[1]!;
    expect(inlineReferences(inline, inAdr).map((r) => [r.target, r.line])).toEqual([
      ['Req-2', 4],
      ['Req-3', 5],
    ]);
  });
});

describe('link (format-archcentric.md, section 6.1)', () => {
  const ctx: RefContext = { fileKind: 'markdown' };
  it.each([
    ['../requirements.md#req-5', 'Req-5'],
    ['../requirements.md', undefined],
    ['../requirements/REQ-5-ricerca.md', 'Req-5'],
    ['../requirements/REQ-5-ricerca.md#req-5.2', 'Req-5.2'],
    ['./ADR-001-autenticazione.md', 'ADR-001'],
    ['./ADR-001-autenticazione.md#d2', 'ADR-001/D2'],
    // `NNNN-...md` is an ADR only in an ADR folder: `decisions/`, `design/` or `adr/`.
    ['../adr/0001-autenticazione.md', 'ADR-001'],
    ['../design/0001-autenticazione.md', 'ADR-001'],
    ['../decisions/0001-autenticazione.md#d2', 'ADR-001/D2'],
    ['./0001-autenticazione.md#d2', undefined],
    ['../docs/01-introduzione.md', undefined],
    ['../decisions.md#adr-1', 'ADR-001'],
    ['../decisions.md#adr-1-d2', 'ADR-001/D2'],
    ['./PLAN-1-prima-versione.md', 'PLAN-1'],
    ['./format-archcentric.md#5-riepilogo', undefined],
    ['mailto:a@b.it', undefined],
  ])('%s → %s', (href, target) => {
    expect(linkTarget(href, ctx)).toBe(target);
  });

  it('the folder of an `NNNN-...md` file is derived from the file the link is written in', () => {
    const inAdrFolder: RefContext = { fileKind: 'adr-file', adr: 1, path: 'spec/adr/ADR-001-a.md' };
    expect(linkTarget('./0018-ciclo-vita.md', inAdrFolder)).toBe('ADR-018');
    expect(linkTarget('0018-ciclo-vita.md#d3', inAdrFolder)).toBe('ADR-018/D3');
    expect(linkTarget('../docs/0018-note.md', inAdrFolder)).toBe(undefined);
    const inSpec: RefContext = { fileKind: 'requirements', path: 'spec/requirements.md' };
    expect(linkTarget('./adr/0018-ciclo-vita.md', inSpec)).toBe('ADR-018');
    expect(linkTarget('./0018-ciclo-vita.md', inSpec)).toBe(undefined);
    expect(linkTarget('./ADR-0018-ciclo-vita.md', inSpec)).toBe('ADR-018');
    // In a subfolder of the ADRs yes; in a `design/` folder under the requirements no: the top folder counts.
    const deep: RefContext = { fileKind: 'adr-file', adr: 1, path: 'spec/adr/area/ADR-001-a.md' };
    expect(linkTarget('./0018-ciclo-vita.md', deep)).toBe('ADR-018');
    const notes: RefContext = {
      fileKind: 'markdown',
      path: 'spec/requirements/design/01-flusso.md',
    };
    expect(linkTarget('./0018-ciclo-vita.md', notes)).toBe(undefined);
  });

  it('an anchor alone refers to the file it is written in', () => {
    expect(linkTarget('#d2', { fileKind: 'decisions', adr: 3 })).toBe('ADR-003/D2');
    expect(linkTarget('#adr-2', { fileKind: 'decisions', adr: 3 })).toBe('ADR-002');
    expect(linkTarget('#req-1.1', { fileKind: 'requirement-file' })).toBe('Req-1.1');
  });
});
