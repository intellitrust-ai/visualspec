import { TestBed } from '@angular/core/testing';
import { I18n, MESSAGES, initialLang } from './i18n';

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
    expect(i18n.t().views['requirements']).toBe('Requisiti');
    i18n.lang.set('en');
    TestBed.tick();
    expect(i18n.t().views['requirements']).toBe('Requirements');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('visualspec.lang')).toBe('en');
  });
});
