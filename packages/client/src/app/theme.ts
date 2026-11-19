import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { DARK_COLORS, LIGHT_COLORS, type NotationColors } from './graph/notation';

/**
 * Il tema dell'interfaccia (Requisito 19): chiaro, scuro o quello del sistema. Il tema scuro è la classe `dark` sulla
 * radice del documento, che cambia i colori di `styles.css`; i colori della vista grafica, che JointJS scrive come
 * attributi SVG (dove le variabili CSS non valgono), sono `colors`.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEMES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

const STORAGE_KEY = 'visualspec.theme';

const isChoice = (v: unknown): v is ThemeChoice => THEMES.includes(v as ThemeChoice);

/** La scelta ricordata, se valida; altrimenti il tema del sistema. */
export function initialTheme(stored: string | null): ThemeChoice {
  return isChoice(stored) ? stored : 'system';
}

@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly storage = storage(this.document.defaultView);

  readonly choice = signal<ThemeChoice>(initialTheme(read(this.storage)));
  /** Il sistema preferisce il tema scuro; segue i cambiamenti mentre la pagina è aperta. */
  private readonly systemDark = signal(false);
  readonly dark = computed(() =>
    this.choice() === 'system' ? this.systemDark() : this.choice() === 'dark',
  );
  /** I colori della notazione delle viste grafiche nel tema attuale. */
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
        // Archivio del browser non disponibile: la scelta vale solo per questa pagina.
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
