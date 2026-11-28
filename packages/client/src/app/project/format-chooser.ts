import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import type {
  ErrorResponse,
  FormatChoiceRequest,
  FormatId,
  ProjectFormat,
  ProjectInfo,
} from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { I18n } from '../i18n';

/** Il nome di un formato, come lo dà il server. */
export const formatName = (id: FormatId, format: ProjectFormat): string =>
  format.available.find((f) => f.id === id)?.name ?? id;

/**
 * La scelta del formato dei documenti (Requisito 20.3; ADR-012 D4): all'apertura di un progetto con un riconoscimento
 * ambiguo, prima di mostrarlo, oppure dal comando che mostra il formato in uso. I formati sono quelli che propone il
 * server. La scelta si salva sul server.
 */
@Component({
  selector: 'app-format-chooser',
  imports: [HlmAlert, HlmButton, HlmSpinner],
  template: `
    <section class="chooser" data-testid="formats" [attr.aria-label]="t().formats.title">
      <h2>{{ t().formats.title }}</h2>
      <p>{{ format().choose ? t().formats.question : t().formats.change }}</p>
      <ul role="radiogroup" [attr.aria-label]="t().formats.title">
        @for (c of options(); track $index) {
          <li>
            <label>
              <input
                type="radio"
                name="formats"
                [checked]="selected() === $index"
                (change)="selected.set($index)"
              />
              {{ c.name }}
              @if (c.current) {
                <span class="current">({{ t().formats.current }})</span>
              }
            </label>
          </li>
        }
      </ul>
      @if (!format().choose && options().length < 2) {
        <p class="hint">{{ t().formats.none }}</p>
      }
      <div class="actions">
        <button hlmBtn [disabled]="saving() || selected() === null" (click)="save()">
          @if (saving()) {
            <hlm-spinner [aria-label]="t().loading" />
          }
          {{ t().formats.choose }}
        </button>
        @if (!format().choose) {
          <button hlmBtn variant="ghost" (click)="cancelled.emit()">
            {{ t().formats.cancel }}
          </button>
        }
      </div>
      @if (error(); as e) {
        <div hlmAlert variant="destructive" role="alert">{{ t().formats.failed(e) }}</div>
      }
    </section>
  `,
  styles: `
    .chooser {
      max-width: 44rem;
      margin: 2rem auto;
      display: grid;
      gap: 0.75rem;
    }
    h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.35rem;
    }
    label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      cursor: pointer;
    }
    .current,
    .hint {
      color: var(--muted-foreground);
    }
    .actions {
      display: flex;
      gap: 0.5rem;
    }
  `,
})
export class FormatChooser {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;

  readonly format = input.required<ProjectFormat>();
  readonly chosen = output<ProjectInfo>();
  readonly cancelled = output<void>();

  protected readonly options = computed(() => {
    const f = this.format();
    return f.choices.map((id) => ({
      id,
      name: formatName(id, f),
      current: !f.choose && f.source !== 'predefinito' && f.id === id,
    }));
  });
  /** Il formato scelto: all'inizio quello in uso, oppure, per la domanda all'apertura, nessuno. */
  protected readonly selected = linkedSignal<number | null>(() => {
    const i = this.options().findIndex((o) => o.current);
    return i >= 0 ? i : null;
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  protected save(): void {
    const option = this.options()[this.selected() ?? -1];
    if (!option) return;
    this.saving.set(true);
    this.error.set(undefined);
    this.http
      // La risposta diventa il progetto mostrato: la descrizione del formato deve essere nella lingua dell'interfaccia.
      .put<ProjectInfo>('/api/format', { format: option.id } satisfies FormatChoiceRequest, {
        params: { lang: this.i18n.lang() },
      })
      .subscribe({
        next: (info) => {
          this.saving.set(false);
          this.chosen.emit(info);
        },
        error: (e: HttpErrorResponse) => {
          this.saving.set(false);
          this.error.set((e.error as ErrorResponse | null)?.error ?? String(e.status));
        },
      });
  }
}
