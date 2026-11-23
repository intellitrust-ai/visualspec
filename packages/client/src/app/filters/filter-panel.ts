import { Component, computed, inject, input, signal } from '@angular/core';
import type { FilesResponse, PriorityFilter, StatusFilter } from '@visualspec/protocol';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { Dismiss } from '../content/dismiss';
import { relationLabel } from '../graph/notation';
import { I18n } from '../i18n';
import {
  KIND_OPTIONS,
  PRIORITIES,
  STATUSES,
  ViewFilters,
  toggle,
  type FilterState,
  type KindOption,
} from './filters';

interface Option {
  id: string;
  label: string;
  checked: boolean;
  set: (on: boolean) => void;
}

/**
 * Il pulsante dei filtri delle viste grafiche e il pannello che apre (Requisito 11): tipo di elemento, priorità,
 * stato, tipo di relazione, citazioni, nodi esterni e relazioni in ingresso.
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
  protected readonly open = signal(false);

  protected readonly groups = computed(() => {
    const s = this.filters.state();
    const t = this.t();
    const set = (change: Partial<FilterState>) => this.filters.update(change);
    const unset = t.filters.unset;
    return [
      {
        key: 'kinds',
        title: t.filters.kinds,
        options: (Object.keys(KIND_OPTIONS) as KindOption[]).map<Option>((k) => ({
          id: `kind-${k}`,
          label: t.filters.kind[k],
          checked: KIND_OPTIONS[k].every((r) => s.kinds.includes(r)),
          set: (on) =>
            set({ kinds: KIND_OPTIONS[k].reduce((kinds, r) => toggle(kinds, r, on), s.kinds) }),
        })),
      },
      {
        key: 'priorities',
        title: t.filters.priority,
        options: PRIORITIES.map<Option>((p: PriorityFilter) => ({
          id: `priority-${p}`,
          label: p === 'nessuna' ? unset : t.filters.priorities[p],
          checked: s.priorities.includes(p),
          set: (on) => set({ priorities: toggle(s.priorities, p, on) }),
        })),
      },
      {
        key: 'statuses',
        title: t.filters.status,
        options: STATUSES.map<Option>((st: StatusFilter) => ({
          id: `status-${st.replace(' ', '-')}`,
          label: st === 'nessuno' ? unset : t.notation.status[st],
          checked: s.statuses.includes(st),
          set: (on) => set({ statuses: toggle(s.statuses, st, on) }),
        })),
      },
      {
        key: 'relations',
        title: t.filters.relations,
        options: [
          ...this.relationTypes().map<Option>((r) => ({
            id: `type-${r.type}`,
            label: relationLabel(r, t.notation),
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
