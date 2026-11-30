import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import type {
  ErrorResponse,
  FormatChoice,
  FormatChoiceRequest,
  ProjectFormats,
  ProjectInfo,
} from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { I18n } from '../i18n';

/** Il nome di una combinazione di formati: i nomi dei suoi formati, ciascuno una volta, nell'ordine delle categorie. */
export function choiceName(choice: FormatChoice, formats: ProjectFormats): string {
  const ids = [...new Set(Object.values(choice))];
  return ids.map((id) => formats.available.find((f) => f.id === id)?.name ?? id).join(' + ');
}

/** I formati in uso, con i loro nomi: quelli attivi per ciascuna categoria. */
export function activeChoice(formats: ProjectFormats): FormatChoice {
  const choice: FormatChoice = {};
  for (const [c, s] of Object.entries(formats.categories)) {
    if (s.format) choice[c as keyof FormatChoice] = s.format;
  }
  return choice;
}

/**
 * Una combinazione proposta è quella in uso se dà gli stessi formati alle categorie scelte dalle impostazioni o dal
 * riconoscimento. Le categorie servite per impostazione predefinita (`predefinito`) non sono nelle combinazioni.
 */
function isActive(choice: FormatChoice, formats: ProjectFormats): boolean {
  const chosen = Object.entries(formats.categories).filter(
    ([, s]) => s.format && s.source !== 'predefinito',
  );
  return (
    Object.keys(choice).length === chosen.length &&
    chosen.every(([c, s]) => choice[c as keyof FormatChoice] === s.format)
  );
}

/**
 * La scelta dei formati dei documenti (Requisito 20.3; ADR-012 D4): all'apertura di un progetto con un riconoscimento
 * ambiguo, prima di mostrarlo, oppure dal comando che mostra i formati in uso. Le combinazioni sono quelle che propone
 * il server; le categorie non si mostrano (ADR-012 D3), solo i nomi dei formati. La scelta si salva sul server.
 */
@Component({
  selector: 'app-format-chooser',
  imports: [HlmAlert, HlmButton, HlmSpinner],
  template: `
    <section class="chooser" data-testid="formats" [attr.aria-label]="t().formats.title">
      <h2>{{ t().formats.title }}</h2>
      <p>{{ formats().choose ? t().formats.question : t().formats.change }}</p>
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
      @if (!formats().choose && options().length < 2) {
        <p class="hint">{{ t().formats.none }}</p>
      }
      <div class="actions">
        <button hlmBtn [disabled]="saving() || selected() === null" (click)="save()">
          @if (saving()) {
            <hlm-spinner [aria-label]="t().loading" />
          }
          {{ t().formats.choose }}
        </button>
        @if (!formats().choose) {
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
  protected readonly t = inject(I18n).t;

  readonly formats = input.required<ProjectFormats>();
  readonly chosen = output<ProjectInfo>();
  readonly cancelled = output<void>();

  protected readonly options = computed(() => {
    const f = this.formats();
    return f.choices.map((choice) => ({
      choice,
      name: choiceName(choice, f),
      current: !f.choose && isActive(choice, f),
    }));
  });
  /** La combinazione scelta: all'inizio quella in uso, oppure, per la domanda all'apertura, nessuna. */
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
      .put<ProjectInfo>('/api/formats', { formats: option.choice } satisfies FormatChoiceRequest)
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
