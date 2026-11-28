import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { FilesResponse, Warning } from '@visualspec/protocol';
import { HlmButton } from '@spartan-ng/helm/button';
import { Dismiss } from '../content/dismiss';
import { rootPrefix } from '../files/file-tree';
import { Format } from '../format/format';
import { I18n, warningText } from '../i18n';

/** Gli avvisi di un file, o del progetto intero (`path` vuoto). */
export interface WarningGroup {
  path: string;
  warnings: Warning[];
}

/** Gli avvisi del progetto, prima quelli sul progetto intero, poi per file nell'ordine dell'elenco dei file. */
export function warningGroups(files: FilesResponse): WarningGroup[] {
  const groups: WarningGroup[] = [];
  // Gli avvisi che non riguardano un file dell'elenco: del progetto intero, poi di `visualspec.layout`.
  for (const w of files.warnings) {
    const group = groups.find((g) => g.path === w.path);
    if (group) group.warnings.push(w);
    else groups.push({ path: w.path, warnings: [w] });
  }
  for (const f of files.files) {
    if (f.warnings.length) groups.push({ path: f.path, warnings: f.warnings });
  }
  return groups;
}

/**
 * Il pulsante con il numero degli avvisi e l'elenco che apre (Requisito 14): ogni avviso con il file, la riga e il
 * testo nella lingua dell'interfaccia; scegliendolo si arriva all'elemento coinvolto, o al punto del documento.
 */
@Component({
  selector: 'app-warning-list',
  imports: [Dismiss, HlmButton],
  host: { class: 'relative block' },
  template: `
    @if (count()) {
      <div [appDismiss]="open()" (dismiss)="open.set(false)">
        <button
          hlmBtn
          variant="outline"
          size="sm"
          class="warn"
          aria-haspopup="dialog"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          ⚠ {{ t().warnings.button(count()) }}
        </button>
        @if (open()) {
          <div
            class="panel"
            role="dialog"
            [attr.aria-label]="t().warnings.title"
            data-testid="warnings"
          >
            @for (g of groups(); track g.path) {
              <h3>{{ g.path ? relative(g.path) : t().warnings.project }}</h3>
              <ul>
                @for (w of g.warnings; track $index) {
                  <li>
                    <button (click)="pick(w)">
                      @if (w.line) {
                        <span class="line">{{ t().warnings.line(w.line) }}</span>
                      }
                      <span>{{ text(w) }}</span>
                    </button>
                  </li>
                }
              </ul>
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    .warn {
      color: var(--vs-warning);
      border-color: var(--vs-warning-border);
      background: var(--vs-warning-background);
    }
    .panel {
      position: absolute;
      z-index: 20;
      top: calc(100% + 4px);
      right: 0;
      width: 34rem;
      max-width: 90vw;
      max-height: 70vh;
      overflow: auto;
      background: var(--background);
      border: 1px solid var(--border);
      border-radius: 8px;
      box-shadow: 0 8px 24px var(--vs-shadow);
      padding: 0.25rem 0 0.5rem;
      font-size: 0.85rem;
    }
    h3 {
      font-weight: 600;
      font-size: 0.8rem;
      padding: 0.5rem 0.75rem 0.15rem;
      color: var(--muted-foreground);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li button {
      display: flex;
      gap: 0.6rem;
      width: 100%;
      text-align: left;
      padding: 0.25rem 0.75rem;
      cursor: pointer;
    }
    li button:hover,
    li button:focus-visible {
      background: var(--accent);
      outline: none;
    }
    .line {
      flex: none;
      min-width: 4.2rem;
      color: var(--muted-foreground);
    }
  `,
})
export class WarningList {
  readonly files = input.required<FilesResponse>();
  /** I nomi dei formati, per gli avvisi che li nominano. */
  readonly formatNames = input<Record<string, string>>({});
  readonly choose = output<Warning>();

  protected readonly t = inject(I18n).t;
  private readonly description = inject(Format).description;
  protected readonly open = signal(false);
  protected readonly groups = computed(() => warningGroups(this.files()));
  protected readonly count = computed(() =>
    this.groups().reduce((n, g) => n + g.warnings.length, 0),
  );

  /** Il percorso come nell'elenco dei file: relativo alla sua sola radice, se è una. */
  protected relative(path: string): string {
    const prefix = rootPrefix(this.files());
    return path.startsWith(prefix) ? path.slice(prefix.length) : path;
  }

  protected text(w: Warning): string {
    return warningText(w, this.t(), this.formatNames(), this.description());
  }

  protected pick(w: Warning): void {
    this.open.set(false);
    this.choose.emit(w);
  }
}
