import { Component, computed, inject, input } from '@angular/core';
import { Format } from '../format/format';
import { Theme } from '../theme';

/**
 * Il genere di una voce dell'elenco dei file (Requisito 4): la vista d'insieme, una cartella, un documento che
 * contiene elementi, un altro documento markdown, un diagramma. L'icona di una voce di elementi, e di una cartella che è
 * un elemento, ha l'accento del tipo del suo elemento principale, che la descrizione del formato sceglie (ADR-012 D3):
 * si vede come è stato riconosciuto ogni file.
 */
export type Category = 'overview' | 'folder' | 'elements' | 'document' | 'diagram';

/** Tracciati su una griglia 24 × 24, disegnati con il contorno. */
const PATHS: Record<Category, string> = {
  // Quattro riquadri: tutti gli elementi del progetto in una vista.
  overview: 'M4 4h6.5v6.5H4z M13.5 4H20v6.5h-6.5z M4 13.5h6.5V20H4z M13.5 13.5H20V20h-6.5z',
  // Una cartella.
  folder:
    'M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.5l2 2.5h7.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z',
  // Un elenco di voci spuntate: gli elementi del documento.
  elements: 'M3.5 6.5l2 2 3.5-3.5 M3.5 15.5l2 2 3.5-3.5 M12.5 7h8 M12.5 16h8',
  // Un foglio.
  document: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',
  // Due riquadri collegati.
  diagram: 'M3.5 4h7v6h-7z M13.5 14h7v6h-7z M7 10v7h6.5',
};

@Component({
  selector: 'app-category-icon',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" [attr.data-category]="category()">
      <path [attr.d]="path()" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      align-self: center;
      color: var(--muted-foreground);
    }
    svg {
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  host: { '[style.color]': 'color()' },
})
export class CategoryIcon {
  readonly category = input.required<Category>();
  /** Il tipo dell'elemento principale, per una voce di elementi: ne dà il colore, lo stesso del bordo dei suoi nodi. */
  readonly type = input<string | undefined>();
  private readonly format = inject(Format).notation;
  private readonly colors = inject(Theme).colors;
  protected readonly path = computed(() => PATHS[this.category()]);
  protected readonly color = computed(() => {
    if (this.category() === 'overview') return 'var(--vs-view-color)';
    const type = this.type();
    const accent = type === undefined ? undefined : this.format().type(type)?.accent;
    return accent ? this.colors().accent[accent].stroke : null;
  });
}
