import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, inject, signal } from '@angular/core';
import { I18n } from '../i18n';

/** Larghezza minima dell'elenco dei file, in pixel. */
export const MIN_WIDTH = 160;
/** Larghezza massima, come frazione della larghezza della pagina. */
const MAX_FRACTION = 0.6;
/** Passo dei tasti freccia. */
const STEP = 16;
const STORAGE_KEY = 'visualspec.filesWidth';

/** La larghezza tra il minimo e il massimo per una pagina larga `total`. */
export function clampWidth(width: number, total: number): number {
  return Math.round(
    Math.max(MIN_WIDTH, Math.min(width, Math.max(MIN_WIDTH, total * MAX_FRACTION))),
  );
}

/**
 * La maniglia tra l'elenco dei file e il contenuto: trascinandola, o con le frecce, si allarga o si restringe l'elenco;
 * il doppio clic torna alla larghezza predefinita. La larghezza è la variabile CSS `--files-width` del contenitore ed è
 * ricordata nel browser; comprende la linea di 1 px della maniglia. Durante il trascinamento si scrive solo lo stile, nessun signal (ADR-005 D3).
 */
@Component({
  selector: 'app-files-resizer',
  template: '',
  host: {
    role: 'separator',
    'aria-orientation': 'vertical',
    tabindex: '0',
    '[attr.aria-label]': 't().files.resize',
    '[attr.title]': 't().files.resizeHint',
    '[attr.aria-valuenow]': 'width() ?? null',
    '[attr.aria-valuemin]': 'min',
    '(pointerdown)': 'start($event)',
    '(keydown)': 'key($event)',
    '(dblclick)': 'commit(undefined)',
  },
  styles: `
    /* Una linea di 1 px, come il bordo che sostituisce; la presa è più larga e si sovrappone ai due lati. */
    :host {
      position: relative;
      display: block;
      width: 1px;
      background: var(--border);
      outline: none;
    }
    :host::before {
      content: '';
      position: absolute;
      inset: 0 -4px;
      z-index: 2;
      cursor: col-resize;
      touch-action: none;
    }
    :host(:hover),
    :host(:focus-visible),
    :host(.dragging) {
      background: var(--ring);
      box-shadow: 0 0 0 1px var(--ring);
    }
  `,
})
export class FilesResizer {
  protected readonly t = inject(I18n).t;
  protected readonly min = MIN_WIDTH;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly storage = storageOf(this.window);

  /** La larghezza scelta in pixel; `undefined` per quella predefinita del foglio di stile. */
  protected readonly width = signal<number | undefined>(stored(this.storage));

  constructor() {
    // Dopo il disegno, quando la maniglia è nel suo contenitore.
    afterRenderEffect(() => this.apply(this.width()));
  }

  /** La larghezza scelta, ricordata subito nel browser. */
  protected commit(width: number | undefined): void {
    this.width.set(width);
    this.apply(width);
    try {
      if (width === undefined) this.storage?.removeItem(STORAGE_KEY);
      else this.storage?.setItem(STORAGE_KEY, String(width));
    } catch {
      // Archivio del browser non disponibile: la larghezza vale solo per questa pagina.
    }
  }

  protected start(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const container = this.host.parentElement;
    if (!container) return;
    this.host.setPointerCapture(event.pointerId);
    this.host.classList.add('dragging');
    const left = container.getBoundingClientRect().left;
    let width = this.current();
    const move = (e: PointerEvent) => {
      width = clampWidth(e.clientX - left, this.total());
      this.apply(width);
    };
    const end = () => {
      this.host.removeEventListener('pointermove', move);
      this.host.removeEventListener('pointerup', end);
      this.host.removeEventListener('pointercancel', end);
      this.host.classList.remove('dragging');
      this.commit(width);
    };
    this.host.addEventListener('pointermove', move);
    this.host.addEventListener('pointerup', end);
    this.host.addEventListener('pointercancel', end);
  }

  protected key(event: KeyboardEvent): void {
    const delta = event.key === 'ArrowLeft' ? -STEP : event.key === 'ArrowRight' ? STEP : 0;
    if (!delta) return;
    event.preventDefault();
    this.commit(clampWidth(this.current() + delta, this.total()));
  }

  /** La larghezza attuale, elenco più la linea della maniglia, anche quando è quella predefinita. */
  private current(): number {
    return (
      this.width() ?? (this.host.previousElementSibling?.getBoundingClientRect().width ?? 0) + 1
    );
  }

  private total(): number {
    return this.host.parentElement?.getBoundingClientRect().width ?? this.window?.innerWidth ?? 0;
  }

  private apply(width: number | undefined): void {
    const style = this.host.parentElement?.style;
    if (!style) return;
    if (width === undefined) style.removeProperty('--files-width');
    else style.setProperty('--files-width', `${width}px`);
  }
}

function storageOf(w: Window | null): Storage | undefined {
  try {
    return w?.localStorage;
  } catch {
    return undefined;
  }
}

function stored(s: Storage | undefined): number | undefined {
  try {
    const n = Number(s?.getItem(STORAGE_KEY) ?? '');
    return Number.isFinite(n) && n >= MIN_WIDTH ? Math.round(n) : undefined;
  } catch {
    return undefined;
  }
}
