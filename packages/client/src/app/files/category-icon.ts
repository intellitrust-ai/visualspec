import { Component, computed, inject, input } from '@angular/core';
import { Format } from '../format/format';
import { Theme } from '../theme';

/**
 * The kind of a file list entry (Requirement 4): the overview, a folder, a document that holds elements, another
 * markdown document, a diagram. The icon of an entry of elements, and of a folder that is an element, has the accent of
 * its main element's type, which the format description picks (ADR-012 D3): one sees how each file was recognised.
 */
export type Category = 'overview' | 'folder' | 'elements' | 'document' | 'diagram';

/** Paths on a 24 × 24 grid, drawn with the outline. */
const PATHS: Record<Category, string> = {
  // Four squares: all the project's elements in one view.
  overview: 'M4 4h6.5v6.5H4z M13.5 4H20v6.5h-6.5z M4 13.5h6.5V20H4z M13.5 13.5H20V20h-6.5z',
  // A folder.
  folder:
    'M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.5l2 2.5h7.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z',
  // A list of checked items: the document's elements.
  elements: 'M3.5 6.5l2 2 3.5-3.5 M3.5 15.5l2 2 3.5-3.5 M12.5 7h8 M12.5 16h8',
  // A sheet.
  document: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',
  // Two linked squares.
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
  /** The type of the main element, for an entry of elements: it gives its colour, the same as its nodes' border. */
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
