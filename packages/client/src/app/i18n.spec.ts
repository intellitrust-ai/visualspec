import { TestBed } from '@angular/core/testing';
import type { Warning } from '@visualspec/protocol';
import { FAKE_FORMAT } from '../testing/fake-format';
import { I18n, MESSAGES, initialLang, warningText } from './i18n';

describe("lingua dell'interfaccia (Requisito 18)", () => {
  it('parte dalla scelta salvata, poi dalla prima lingua nota del browser, altrimenti inglese', () => {
    expect(initialLang('en', ['it-IT'])).toBe('en');
    expect(initialLang(null, ['de-DE', 'it-IT', 'en'])).toBe('it');
    expect(initialLang('fr', ['EN-gb'])).toBe('en');
    expect(initialLang(null, ['de', 'fr'])).toBe('en');
    expect(initialLang(null, [])).toBe('en');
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
      { ...at, kind: 'file-non-leggibile', params: { reason: 'EACCES' } },
      'Il file non si può leggere: permesso negato',
      'The file cannot be read: permission denied',
    ],
    [
      { ...at, kind: 'file-non-leggibile', params: { reason: 'EIO' } },
      'Il file non si può leggere: EIO',
      'The file cannot be read: EIO',
    ],
  ];

  it.each(cases)('compone il testo dal tipo e dai parametri: %#', (w, it, en) => {
    expect(warningText(w, MESSAGES.it)).toBe(it);
    expect(warningText(w, MESSAGES.en)).toBe(en);
  });

  it('compone gli avvisi del formato dalla sua descrizione, senza voci nel dizionario (ADR-012 D3)', () => {
    const w = (kind: string, params: Record<string, string | number>): Warning => ({
      path: 'ricette/pane.md',
      format: true,
      kind,
      params,
    });
    expect(warningText(w('passo-senza-tempo', { passo: '3' }), MESSAGES.it, {}, FAKE_FORMAT)).toBe(
      'Il passo 3 non dice quanto dura',
    );
    // Un testo che dipende da un parametro.
    const described = {
      ...FAKE_FORMAT,
      warnings: {
        'dose-mancante': {
          by: 'unita',
          texts: { grammi: 'Mancano i grammi di {nome}', pezzi: 'Mancano i pezzi di {nome}' },
        },
      },
    };
    expect(
      warningText(w('dose-mancante', { unita: 'pezzi', nome: 'uova' }), MESSAGES.it, {}, described),
    ).toBe('Mancano i pezzi di uova');
    // Senza descrizione resta il tipo con i parametri: l'avviso non si perde.
    expect(warningText(w('passo-senza-tempo', { passo: '3' }), MESSAGES.en)).toBe(
      'passo-senza-tempo (passo: 3)',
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
