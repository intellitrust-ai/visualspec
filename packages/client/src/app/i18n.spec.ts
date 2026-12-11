import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { Warning } from '@visualspec/protocol';
import { FAKE_FORMAT } from '../testing/fake-format';
import { I18n, MESSAGES, failureReason, initialLang, warningText } from './i18n';

describe('interface language (Requirement 18)', () => {
  it("starts from the saved choice, then from the browser's first known language, otherwise English", () => {
    expect(initialLang('en', ['it-IT'])).toBe('en');
    expect(initialLang(null, ['de-DE', 'it-IT', 'en'])).toBe('it');
    expect(initialLang('fr', ['EN-gb'])).toBe('en');
    expect(initialLang(null, ['de', 'fr'])).toBe('en');
    expect(initialLang(null, [])).toBe('en');
  });

  it('changing language updates the texts, <html lang> and the saved choice', () => {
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

describe('warnings in the interface language (Requirements 14 and 18)', () => {
  const at = { path: 'spec/requirements.md', line: 3 };
  const cases: [Warning, string, string][] = [
    [
      { ...at, kind: 'unresolved-reference', params: { target: 'Req-9' } },
      'Req-9 non esiste: il riferimento non è risolto',
      'Req-9 does not exist: the reference is unresolved',
    ],
    [
      {
        ...at,
        kind: 'duplicate-requirement',
        params: { id: 'Req-1', first: { path: 'spec/requirements/REQ-1-a.md', line: 1 } },
      },
      'Req-1 è già definito in spec/requirements/REQ-1-a.md (riga 1): vale quello',
      'Req-1 is already defined in spec/requirements/REQ-1-a.md (line 1): that one applies',
    ],
    [
      { ...at, kind: 'duplicate-requirement', params: { id: 'Req-1' } },
      'Req-1 compare più volte nel file: vale il primo',
      'Req-1 appears more than once in the file: the first one applies',
    ],
    [
      { ...at, kind: 'unreadable-file', params: { reason: 'EACCES' } },
      'Il file non si può leggere: permesso negato',
      'The file cannot be read: permission denied',
    ],
    [
      { ...at, kind: 'unreadable-file', params: { reason: 'EIO' } },
      'Il file non si può leggere: EIO',
      'The file cannot be read: EIO',
    ],
  ];

  it.each(cases)('composes the text from the kind and the parameters: %#', (w, it, en) => {
    expect(warningText(w, MESSAGES.it)).toBe(it);
    expect(warningText(w, MESSAGES.en)).toBe(en);
  });

  it('composes the format warnings from its description, without dictionary entries (ADR-012 D3)', () => {
    const w = (kind: string, params: Record<string, string | number>): Warning => ({
      path: 'ricette/pane.md',
      format: true,
      kind,
      params,
    });
    expect(warningText(w('step-without-time', { passo: '3' }), MESSAGES.it, {}, FAKE_FORMAT)).toBe(
      'Il passo 3 non dice quanto dura',
    );
    // A text that depends on a parameter.
    const described = {
      ...FAKE_FORMAT,
      warnings: {
        'missing-amount': {
          by: 'unita',
          texts: { grammi: 'Mancano i grammi di {nome}', pezzi: 'Mancano i pezzi di {nome}' },
        },
      },
    };
    expect(
      warningText(
        w('missing-amount', { unita: 'pezzi', nome: 'uova' }),
        MESSAGES.it,
        {},
        described,
      ),
    ).toBe('Mancano i pezzi di uova');
    // Without a description the kind with the parameters stays: the warning is not lost.
    expect(warningText(w('step-without-time', { passo: '3' }), MESSAGES.en)).toBe(
      'step-without-time (passo: 3)',
    );
  });

  it('names the formats with their name (Requirement 20.3)', () => {
    const names = { openspec: 'OpenSpec', 'architecture-centric': 'architecture-centric' };
    const w: Warning = {
      path: '',
      kind: 'format-mismatch',
      params: { format: 'architecture-centric', saved: true, candidates: ['openspec'] },
    };
    expect(warningText(w, MESSAGES.it, names)).toBe(
      'I documenti sono riconosciuti da OpenSpec, ma resta in uso architecture-centric, salvato nelle impostazioni: scegli per cambiare',
    );
    const kept: Warning = {
      path: '',
      kind: 'format-mismatch',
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
        { path: 'spec/visualspec.settings', kind: 'invalid-settings', params: {} },
        MESSAGES.it,
      ),
    ).toBe('visualspec.settings non è valido: i documenti sono riconosciuti da soli');
  });
});

describe('failureReason (Requirement 18)', () => {
  const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

  it("says the server's codes in the interface language", () => {
    expect(failureReason(http(400, { error: 'not-a-folder' }), MESSAGES.it)).toBe(
      'non è una cartella',
    );
    expect(failureReason(http(400, { error: 'not-a-folder' }), MESSAGES.en)).toBe(
      'it is not a folder',
    );
    expect(failureReason(http(500, { error: 'EACCES' }), MESSAGES.it)).toBe('permesso negato');
  });

  it("never shows the server's English messages", () => {
    expect(failureReason(http(400, { error: 'Give the folder' }), MESSAGES.it)).toBe(
      MESSAGES.it.graph.saveReasons.rejected,
    );
    expect(failureReason(http(400, { error: 'constructor' }), MESSAGES.it)).toBe(
      MESSAGES.it.graph.saveReasons.rejected,
    );
    expect(failureReason(http(0, null), MESSAGES.it)).toBe(MESSAGES.it.graph.saveReasons.offline);
    expect(failureReason(new Error('x'), MESSAGES.it)).toBe(MESSAGES.it.graph.saveReasons.server);
  });
});
