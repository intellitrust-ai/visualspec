import { Component, computed, inject, input, signal } from '@angular/core';
import type { FilesResponse } from '@visualspec/protocol';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { Dismiss } from '../content/dismiss';
import { Format, heading } from '../format/format';
import { I18n } from '../i18n';
import { NONE, ViewFilters, filterTypes, toggle, type FilterState } from './filters';

interface Option {
  id: string;
  label: string;
  checked: boolean;
  set: (on: boolean) => void;
}

/**
 * Il pulsante dei filtri delle viste grafiche e il pannello che apre (Requisito 11): tipo di elemento, stato, attributi
 * filtrabili, tipo di relazione, citazioni, nodi esterni e relazioni in ingresso. Tipi, stati e attributi sono quelli
 * della descrizione del formato (ADR-012 D3).
 */
@Component({
  selector: 'app-filter-panel',
  imports: [Dismiss, HlmButton, HlmCheckbox],
  host: { class: 'relative block' },
  template: `
    <div [appDismiss]="open()" (dismiss)="open.set(false)">
      <button
        hlmBtn
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        [attr.aria-expanded]="open()"
        (click)="open.set(!open())"
      >
        {{ t().filters.button }}
        @if (filters.active()) {
          <span class="count">{{ filters.active() }}</span>
        }
      </button>
      @if (open()) {
        <div class="panel" role="dialog" [attr.aria-label]="t().filters.label">
          @for (g of groups(); track g.key) {
            <fieldset>
              <legend>{{ g.title }}</legend>
              @for (o of g.options; track o.id) {
                <span class="option">
                  <hlm-checkbox
                    [inputId]="'filter-' + o.id"
                    [checked]="o.checked"
                    (checkedChange)="o.set($event)"
                  />
                  <label [for]="'filter-' + o.id">{{ o.label }}</label>
                </span>
              }
            </fieldset>
          }
          <div class="flex justify-end">
            <button hlmBtn variant="ghost" size="sm" (click)="filters.reset()">
              {{ t().filters.reset }}
            </button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .count {
      border-radius: 999px;
      background: var(--primary);
      color: var(--primary-foreground);
      font-size: 0.7rem;
      padding: 0 0.4rem;
    }
    .panel {
      position: absolute;
      z-index: 20;
      top: calc(100% + 4px);
      right: 0;
      width: 26rem;
      max-height: 75vh;
      overflow: auto;
      background: var(--background);
      border: 1px solid var(--border);
      border-radius: 8px;
      box-shadow: 0 8px 24px var(--vs-shadow);
      padding: 0.5rem 0.75rem;
      font-size: 0.85rem;
    }
    fieldset {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 0.9rem;
      margin-bottom: 0.6rem;
    }
    legend {
      font-weight: 600;
      font-size: 0.78rem;
      color: var(--muted-foreground);
      margin-bottom: 0.25rem;
    }
    .option {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }
    .option label {
      cursor: pointer;
    }
  `,
})
export class FilterPanel {
  /** I tipi di relazione del progetto, citazioni escluse (`FilesResponse.relationTypes`). */
  readonly relationTypes = input<FilesResponse['relationTypes']>([]);

  protected readonly filters = inject(ViewFilters);
  protected readonly t = inject(I18n).t;
  private readonly format = inject(Format);
  protected readonly open = signal(false);

  protected readonly groups = computed(() => {
    const s = this.filters.state();
    const t = this.t();
    const d = this.format.description();
    const notation = this.format.notation();
    const set = (change: Partial<FilterState>) => this.filters.update(change);
    const unset = t.filters.unset;
    return [
      {
        key: 'kinds',
        title: t.filters.kinds,
        options: filterTypes(d).map<Option>((id) => ({
          id: `element-type-${id}`,
          label: heading(notation.type(id)?.plural ?? id),
          checked: !s.types.includes(id),
          set: (on) => set({ types: toggle(s.types, id, !on) }),
        })),
      },
      ...(d?.attributes ?? [])
        .filter((a) => a.filter)
        .map((a) => {
          const hidden = s.values[a.id] ?? [];
          return {
            key: `attribute-${a.id}`,
            title: a.label,
            options: [
              ...a.values.map((v) => ({ id: v.id, label: v.label })),
              { id: NONE, label: unset },
            ].map<Option>((v) => ({
              id: `attribute-${a.id}-${v.id}`,
              label: v.label,
              checked: !hidden.includes(v.id),
              set: (on) => set({ values: { ...s.values, [a.id]: toggle(hidden, v.id, !on) } }),
            })),
          };
        }),
      {
        key: 'statuses',
        title: t.filters.status,
        options: [
          ...(d?.statuses ?? []).map((v) => ({ id: v.id, label: v.label })),
          { id: NONE, label: unset },
        ].map<Option>((v) => ({
          id: `status-${v.id}`,
          label: v.label,
          checked: !s.statuses.includes(v.id),
          set: (on) => set({ statuses: toggle(s.statuses, v.id, !on) }),
        })),
      },
      {
        key: 'relations',
        title: t.filters.relations,
        options: [
          ...this.relationTypes().map<Option>((r) => ({
            id: `relation-type-${r.type}`,
            label: notation.relation(r.type, r.label).label,
            checked: !s.hiddenTypes.includes(r.type),
            set: (on) => set({ hiddenTypes: toggle(s.hiddenTypes, r.type, !on) }),
          })),
          {
            id: 'citations',
            label: t.filters.citations,
            checked: s.citations,
            set: (on) => set({ citations: on }),
          },
        ],
      },
      {
        key: 'show',
        title: t.filters.show,
        options: [
          {
            id: 'external',
            label: t.filters.external,
            checked: s.external,
            set: (on) => set({ external: on }),
          },
          {
            id: 'incoming',
            label: t.filters.incoming,
            checked: s.incoming,
            set: (on) => set({ incoming: on }),
          },
        ],
      },
    ];
  });
}
