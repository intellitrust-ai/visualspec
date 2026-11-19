import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, inject, input, signal } from '@angular/core';

/** Passo dei tasti freccia, in pixel. */
const STEP = 16;

/** La larghezza tra `min` e la frazione `maxFraction` di un contenitore largo `total`. */
export function clampWidth(width: number, total: number, min: number, maxFraction: number): number {
  return Math.round(Math.max(min, Math.min(width, Math.max(min, total * maxFraction))));
}

/**
 * La maniglia sul bordo di un pannello (ADR-011 D5): trascinandola, o con le frecce, si allarga o si restringe il
 * pannello; il doppio clic torna alla larghezza predefinita. Il pannello è l'elemento accanto alla maniglia: quello
 * prima (`side="start"`, es. l'elenco dei file a sinistra) o quello dopo (`side="end"`, es. il pannello di dettaglio
 * a destra). La larghezza è la variabile CSS `variable` del contenitore, che la griglia usa per la colonna, ed è
 * ricordata nel browser con la chiave `storageKey`; comprende la linea di 1 px della maniglia. Durante il trascinamento
 * si scrive solo lo stile, nessun signal (ADR-005 D3).
 */
@Component({
  selector: 'app-resizer',
  template: '',
  host: {
    role: 'separator',
    'aria-orientation': 'vertical',
    tabindex: '0',
    '[attr.aria-label]': 'label()',
    '[attr.title]': 'hint()',
    '[attr.aria-valuenow]': 'width() ?? null',
    '[attr.aria-valuemin]': 'min()',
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
export class Resizer {
  /** Il pannello è prima della maniglia (`start`) o dopo (`end`). */
  readonly side = input<'start' | 'end'>('start');
  /** La variabile CSS del contenitore con la larghezza, es. `--files-width`. */
  readonly variable = input.required<string>();
  readonly storageKey = input.required<string>();
  /** Larghezza minima in pixel. */
  readonly min = input(160);
  /** Larghezza massima, come frazione della larghezza del contenitore. */
  readonly maxFraction = input(0.6);
  readonly label = input.required<string>();
  readonly hint = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly storage = storageOf(this.window);

  /** La larghezza scelta in pixel; `undefined` per quella predefinita del foglio di stile. */
  protected readonly width = signal<number | undefined>(undefined);
  private loaded = false;

  constructor() {
    // Dopo il disegno, quando la maniglia è nel suo contenitore e gli input sono noti.
    afterRenderEffect(() => {
      if (!this.loaded) {
        this.loaded = true;
        this.width.set(stored(this.storage, this.storageKey(), this.min()));
      }
      this.apply(this.width());
    });
  }

  /** La larghezza scelta, ricordata subito nel browser. */
  protected commit(width: number | undefined): void {
    this.width.set(width);
    this.apply(width);
    try {
      if (width === undefined) this.storage?.removeItem(this.storageKey());
      else this.storage?.setItem(this.storageKey(), String(width));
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
    const box = container.getBoundingClientRect();
    const end = this.side() === 'end';
    let width = this.current();
    const move = (e: PointerEvent) => {
      width = this.clamp(end ? box.right - e.clientX : e.clientX - box.left);
      this.apply(width);
    };
    const stop = () => {
      this.host.removeEventListener('pointermove', move);
      this.host.removeEventListener('pointerup', stop);
      this.host.removeEventListener('pointercancel', stop);
      this.host.classList.remove('dragging');
      this.commit(width);
    };
    this.host.addEventListener('pointermove', move);
    this.host.addEventListener('pointerup', stop);
    this.host.addEventListener('pointercancel', stop);
  }

  protected key(event: KeyboardEvent): void {
    // La freccia verso il pannello lo restringe, quella verso il resto della pagina lo allarga.
    const sign = this.side() === 'end' ? -1 : 1;
    const delta =
      event.key === 'ArrowLeft' ? -STEP * sign : event.key === 'ArrowRight' ? STEP * sign : 0;
    if (!delta) return;
    event.preventDefault();
    this.commit(this.clamp(this.current() + delta));
  }

  private clamp(width: number): number {
    const total =
      this.host.parentElement?.getBoundingClientRect().width ?? this.window?.innerWidth ?? 0;
    return clampWidth(width, total, this.min(), this.maxFraction());
  }

  /** La larghezza attuale, pannello più la linea della maniglia, anche quando è quella predefinita. */
  private current(): number {
    const panel =
      this.side() === 'end' ? this.host.nextElementSibling : this.host.previousElementSibling;
    return this.width() ?? (panel?.getBoundingClientRect().width ?? 0) + 1;
  }

  private apply(width: number | undefined): void {
    const style = this.host.parentElement?.style;
    if (!style) return;
    if (width === undefined) style.removeProperty(this.variable());
    else style.setProperty(this.variable(), `${width}px`);
  }
}

function storageOf(w: Window | null): Storage | undefined {
  try {
    return w?.localStorage;
  } catch {
    return undefined;
  }
}

function stored(s: Storage | undefined, key: string, min: number): number | undefined {
  try {
    const n = Number(s?.getItem(key) ?? '');
    return Number.isFinite(n) && n >= min ? Math.round(n) : undefined;
  } catch {
    return undefined;
  }
}
