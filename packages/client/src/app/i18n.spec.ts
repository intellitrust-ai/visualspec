import { TestBed } from '@angular/core/testing';
import type { Warning } from '@visualspec/protocol';
import { I18n, MESSAGES, initialLang, warningText } from './i18n';

describe("lingua dell'interfaccia (Requisito 18)", () => {
  it('parte dalla scelta salvata, poi dalla prima lingua nota del browser, altrimenti inglese', () => {
    expect(initialLang('en', ['it-IT'])).toBe('en');
    expect(initialLang(null, ['de-DE', 'it-IT', 'en'])).toBe('it');
    expect(initialLang('fr', ['EN-gb'])).toBe('en');
    expect(initialLang(null, ['de', 'fr'])).toBe('en');
    expect(initialLang(null, [])).toBe('en');
  });

  it('i due dizionari nominano gli stessi stati e tipi di relazione', () => {
    expect(Object.keys(MESSAGES.en.notation.status)).toEqual(
      Object.keys(MESSAGES.it.notation.status),
    );
    expect(Object.keys(MESSAGES.en.notation.relation)).toEqual(
      Object.keys(MESSAGES.it.notation.relation),
    );
  });

  it('cambiando lingua aggiorna i testi, <html lang> e la scelta salvata', () => {
    localStorage.setItem('visualspec.lang', 'it');
    const i18n = TestBed.inject(I18n);
    expect(i18n.t().views['all']).toBe("Vista d'insieme");
    i18n.lang.set('en');
    TestBed.tick();
    expect(i18n.t().views['all']).toBe('Overview');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('visualspec.lang')).toBe('en');
  });
});

describe("avvisi nella lingua dell'interfaccia (Requisiti 14 e 18)", () => {
  const at = { path: 'spec/requirements.md', line: 3 };
  const cases: [Warning, string, string][] = [
    [
      { ...at, kind: 'riferimento-non-risolto', params: { target: 'Req-9' } },
      'Req-9 non esiste: il riferimento non è risolto',
      'Req-9 does not exist: the reference is unresolved',
    ],
    [
      {
        ...at,
        kind: 'requisito-duplicato',
        params: { id: 'Req-1', first: { path: 'spec/requirements/REQ-1-a.md', line: 1 } },
      },
      'Req-1 è già definito in spec/requirements/REQ-1-a.md (riga 1): vale quello',
      'Req-1 is already defined in spec/requirements/REQ-1-a.md (line 1): that one applies',
    ],
    [
      { ...at, kind: 'requisito-duplicato', params: { id: 'Req-1' } },
      'Req-1 compare più volte nel file: vale il primo',
      'Req-1 appears more than once in the file: the first one applies',
    ],
    [
      { ...at, kind: 'valore-non-riconosciuto', params: { attribute: 'status', value: 'boh' } },
      'Stato non riconosciuto: "boh"',
      'Unrecognized status: "boh"',
    ],
    [
      { ...at, kind: 'titolo-non-riconosciuto', params: { heading: 'Note', expected: 'adr' } },
      '"Note" non è il titolo di un ADR con il suo numero: la sezione è ignorata',
      '"Note" is not the heading of a numbered ADR: the section is ignored',
    ],
    [
      { ...at, kind: 'file-non-leggibile', params: { reason: 'EACCES' } },
      'Il file non si può leggere: permesso negato',
      'The file cannot be read: permission denied',
    ],
    [
      { ...at, kind: 'file-non-leggibile', params: { reason: 'EIO' } },
      'Il file non si può leggere: EIO',
      'The file cannot be read: EIO',
    ],
    [
      { path: '', kind: 'adr-mancanti', params: {} },
      'Nessun ADR trovato nella cartella delle specifiche',
      'No ADRs found in the specification folder',
    ],
  ];

  it.each(cases)('compone il testo dal tipo e dai parametri: %#', (w, it, en) => {
    expect(warningText(w, MESSAGES.it)).toBe(it);
    expect(warningText(w, MESSAGES.en)).toBe(en);
  });

  it('compone gli avvisi del formato OpenSpec (Requisito 22.6)', () => {
    const w = (kind: Warning['kind'], params: object) =>
      ({ path: 'openspec/changes/x/specs/a/spec.md', kind, params }) as Warning;
    expect(
      warningText(w('rinomina-incompleta', { missing: 'to', name: 'Login' }), MESSAGES.it),
    ).toBe('La rinomina di "Login" non ha il TO con il nome nuovo: è ignorata');
    expect(
      warningText(w('scenario-livello-errato', { name: 'Valid code', level: 3 }), MESSAGES.en),
    ).toBe(
      'The scenario "Valid code" has a level-3 heading: OpenSpec only recognises #### Scenario:',
    );
    expect(
      warningText(
        w('cambiamento-duplicato', {
          name: 'add-2fa',
          first: { path: 'openspec/changes/add-2fa/proposal.md', line: 1 },
        }),
        MESSAGES.it,
      ),
    ).toBe("La change add-2fa c'è già in openspec/changes/add-2fa/proposal.md: vale quella");
    expect(
      warningText(w('requisito-fuori-da-operazione', { name: 'Credit notes' }), MESSAGES.en),
    ).toBe(
      'The requirement "Credit notes" is not in an ADDED, MODIFIED, REMOVED or RENAMED section: it is ignored',
    );
  });

  it('nomina i formati con il loro nome (Requisito 20.3)', () => {
    const names = { openspec: 'OpenSpec', 'architecture-centric': 'architecture-centric' };
    const w: Warning = {
      path: '',
      kind: 'formato-diverso',
      params: { format: 'architecture-centric', saved: true, candidates: ['openspec'] },
    };
    expect(warningText(w, MESSAGES.it, names)).toBe(
      'I documenti sono riconosciuti da OpenSpec, ma resta in uso architecture-centric, salvato nelle impostazioni: scegli per cambiare',
    );
    const kept: Warning = {
      path: '',
      kind: 'formato-diverso',
      params: {
        format: 'architecture-centric',
        saved: false,
        candidates: ['architecture-centric', 'openspec'],
      },
    };
    expect(warningText(kept, MESSAGES.en, names)).toBe(
      'The documents are recognised by architecture-centric, OpenSpec, but architecture-centric stays in use: choose to change',
    );
    expect(
      warningText(
        { path: 'spec/visualspec.settings', kind: 'impostazioni-non-valide', params: {} },
        MESSAGES.it,
      ),
    ).toBe('visualspec.settings non è valido: i documenti sono riconosciuti da soli');
  });
});
