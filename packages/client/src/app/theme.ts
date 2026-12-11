import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { DARK_COLORS, LIGHT_COLORS, type NotationColors } from './graph/notation';

/**
 * The interface theme (Requirement 19): light, dark or the system's. The dark theme is the `dark` class on the
 * document root, which changes the colours of `styles.css`; the graph view's colours, which JointJS writes as SVG
 * attributes (where CSS variables do not apply), are `colors`.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEMES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

const STORAGE_KEY = 'visualspec.theme';

const isChoice = (v: unknown): v is ThemeChoice => THEMES.includes(v as ThemeChoice);

/** The remembered choice, if valid; otherwise the system theme. */
export function initialTheme(stored: string | null): ThemeChoice {
  return isChoice(stored) ? stored : 'system';
}

@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly storage = storage(this.document.defaultView);

  readonly choice = signal<ThemeChoice>(initialTheme(read(this.storage)));
  /** The system prefers the dark theme; it follows the changes while the page is open. */
  private readonly systemDark = signal(false);
  readonly dark = computed(() =>
    this.choice() === 'system' ? this.systemDark() : this.choice() === 'dark',
  );
  /** The notation colours of the graph views in the current theme. */
  readonly colors = computed<NotationColors>(() => (this.dark() ? DARK_COLORS : LIGHT_COLORS));

  constructor() {
    const query = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    if (query) {
      this.systemDark.set(query.matches);
      const change = (e: MediaQueryListEvent) => this.systemDark.set(e.matches);
      query.addEventListener('change', change);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', change));
    }
    effect(() => {
      this.document.documentElement.classList.toggle('dark', this.dark());
    });
    effect(() => {
      const choice = this.choice();
      try {
        this.storage?.setItem(STORAGE_KEY, choice);
      } catch {
        // Browser storage not available: the choice holds only for this page.
      }
    });
  }
}

function storage(w: Window | null): Storage | undefined {
  try {
    return w?.localStorage;
  } catch {
    return undefined;
  }
}

function read(s: Storage | undefined): string | null {
  try {
    return s?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}
