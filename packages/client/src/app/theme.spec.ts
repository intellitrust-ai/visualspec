import { TestBed } from '@angular/core/testing';
import { DARK_COLORS, LIGHT_COLORS } from './graph/notation';
import { Theme, initialTheme } from './theme';

describe('interface theme (Requirement 19)', () => {
  afterEach(() => {
    localStorage.removeItem('visualspec.theme');
    document.documentElement.classList.remove('dark');
  });

  it('starts from the saved choice, otherwise from the system theme', () => {
    expect(initialTheme('dark')).toBe('dark');
    expect(initialTheme('light')).toBe('light');
    expect(initialTheme('system')).toBe('system');
    expect(initialTheme('blu')).toBe('system');
    expect(initialTheme(null)).toBe('system');
  });

  it('the dark theme puts the dark class on the root, changes the notation colours and stays saved', () => {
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

  it('the two palettes have the same accents', () => {
    expect(Object.keys(DARK_COLORS.accent).sort()).toEqual(Object.keys(LIGHT_COLORS.accent).sort());
  });
});
