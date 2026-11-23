import { Component, computed, input } from '@angular/core';
import type { ElementRole } from '@visualspec/protocol';

/**
 * La categoria di una voce dell'elenco dei file (Requisito 4): la stessa icona contrassegna la vista che riunisce una
 * categoria e i file riconosciuti di quella categoria. Per le viste e i file di elementi viene dal ruolo
 * (`ROLE_CATEGORY`, ADR-012 D2).
 */
export type Category =
  'overview' | 'groups' | 'requirements' | 'decisions' | 'plans' | 'document' | 'diagram';

/** La categoria degli elementi di ciascun ruolo: registri e decisioni hanno la stessa. */
export const ROLE_CATEGORY: Record<ElementRole, Category> = {
  gruppo: 'groups',
  requisito: 'requirements',
  registro: 'decisions',
  decisione: 'decisions',
  cambiamento: 'plans',
};

/** Tracciati su una griglia 24 × 24, disegnati con il contorno. */
const PATHS: Record<Category, string> = {
  // Quattro riquadri: tutti gli elementi del progetto in una vista.
  overview: 'M4 4h6.5v6.5H4z M13.5 4H20v6.5h-6.5z M4 13.5h6.5V20H4z M13.5 13.5H20V20h-6.5z',
  // Una cartella: un gruppo di requisiti.
  groups:
    'M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.5l2 2.5h7.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z',
  // Un elenco di voci spuntate.
  requirements: 'M3.5 6.5l2 2 3.5-3.5 M3.5 15.5l2 2 3.5-3.5 M12.5 7h8 M12.5 16h8',
  // Il rombo della decisione.
  decisions: 'M12 3l9 9-9 9-9-9z M12 8v5 M12 16v.5',
  // Una bandierina: la tappa da raggiungere.
  plans: 'M5.5 21V3.5 M5.5 4h12l-2.5 4.5 2.5 4.5h-12',
  // Un foglio.
  document: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',
  // Due riquadri collegati.
  diagram: 'M3.5 4h7v6h-7z M13.5 14h7v6h-7z M7 10v7h6.5',
};

/** Colori delle categorie, gli stessi dei bordi dei nodi (`notation.ts`), in `styles.css` per i due temi. */
const COLORS: Partial<Record<Category, string>> = {
  overview: 'var(--vs-view-color)',
  groups: 'var(--vs-group)',
  requirements: 'var(--vs-requirement)',
  decisions: 'var(--vs-adr)',
  plans: 'var(--vs-plan)',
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
  protected readonly path = computed(() => PATHS[this.category()]);
  protected readonly color = computed(() => COLORS[this.category()] ?? null);
}
