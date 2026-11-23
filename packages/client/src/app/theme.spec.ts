import { TestBed } from '@angular/core/testing';
import { DARK_COLORS, LIGHT_COLORS } from './graph/notation';
import { Theme, initialTheme } from './theme';

describe("tema dell'interfaccia (Requisito 19)", () => {
  afterEach(() => {
    localStorage.removeItem('visualspec.theme');
    document.documentElement.classList.remove('dark');
  });

  it('parte dalla scelta salvata, altrimenti dal tema del sistema', () => {
    expect(initialTheme('dark')).toBe('dark');
    expect(initialTheme('light')).toBe('light');
    expect(initialTheme('system')).toBe('system');
    expect(initialTheme('blu')).toBe('system');
    expect(initialTheme(null)).toBe('system');
  });

  it('il tema scuro mette la classe dark sulla radice, cambia i colori della notazione e resta salvato', () => {
    localStorage.setItem('visualspec.theme', 'light');
    const theme = TestBed.inject(Theme);
    TestBed.tick();
    expect(theme.dark()).toBe(false);
    expect(theme.colors()).toBe(LIGHT_COLORS);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    theme.choice.set('dark');
    TestBed.tick();
    expect(theme.colors()).toBe(DARK_COLORS);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('visualspec.theme')).toBe('dark');
  });

  it('le due tavolozze colorano gli stessi tipi di relazione e di nodo', () => {
    expect(Object.keys(DARK_COLORS.relation).sort()).toEqual(
      Object.keys(LIGHT_COLORS.relation).sort(),
    );
    expect(Object.keys(DARK_COLORS.role).sort()).toEqual(Object.keys(LIGHT_COLORS.role).sort());
  });
});
