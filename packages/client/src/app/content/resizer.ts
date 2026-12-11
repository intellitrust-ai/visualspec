import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, inject, input, signal } from '@angular/core';

/** Step of the arrow keys, in pixels. */
const STEP = 16;

/** The width between `min` and the fraction `maxFraction` of a container `total` wide. */
export function clampWidth(width: number, total: number, min: number, maxFraction: number): number {
  return Math.round(Math.max(min, Math.min(width, Math.max(min, total * maxFraction))));
}

/**
 * The handle on the edge of a panel (ADR-011 D5): dragging it, or with the arrows, widens or narrows the panel; a
 * double click goes back to the default width. The panel is the element beside the handle: the one before
 * (`side="start"`, e.g. the file list on the left) or the one after (`side="end"`, e.g. the detail panel on the
 * right). The width is the container's CSS variable `variable`, which the grid uses for the column, and is remembered
 * in the browser under the key `storageKey`; it includes the handle's 1 px line. During the drag only the style is
 * written, no signal (ADR-005 D3).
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
    /* A 1 px line, like the border it replaces; the grip is wider and overlaps both sides. */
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
  /** The panel is before the handle (`start`) or after it (`end`). */
  readonly side = input<'start' | 'end'>('start');
  /** The container's CSS variable with the width, e.g. `--files-width`. */
  readonly variable = input.required<string>();
  readonly storageKey = input.required<string>();
  /** Minimum width in pixels. */
  readonly min = input(160);
  /** Maximum width, as a fraction of the container's width. */
  readonly maxFraction = input(0.6);
  readonly label = input.required<string>();
  readonly hint = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly storage = storageOf(this.window);

  /** The chosen width in pixels; `undefined` for the style sheet's default. */
  protected readonly width = signal<number | undefined>(undefined);
  private loaded = false;

  constructor() {
    // After drawing, when the handle is in its container and the inputs are known.
    afterRenderEffect(() => {
      if (!this.loaded) {
        this.loaded = true;
        this.width.set(stored(this.storage, this.storageKey(), this.min()));
      }
      this.apply(this.width());
    });
  }

  /** The chosen width, remembered at once in the browser. */
  protected commit(width: number | undefined): void {
    this.width.set(width);
    this.apply(width);
    try {
      if (width === undefined) this.storage?.removeItem(this.storageKey());
      else this.storage?.setItem(this.storageKey(), String(width));
    } catch {
      // Browser storage not available: the width holds only for this page.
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
    // The arrow towards the panel narrows it, the one towards the rest of the page widens it.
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

  /** The current width, panel plus the handle's line, also when it is the default one. */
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
