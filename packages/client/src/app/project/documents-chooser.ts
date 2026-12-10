import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, output, signal } from '@angular/core';
import type {
  DocumentsChoiceRequest,
  ErrorResponse,
  ProjectFolderListing,
  ProjectInfo,
} from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { I18n } from '../i18n';

/**
 * La scelta della cartella dei documenti (Requisito 8.1; ADR-012 D4): quando nella cartella del progetto non ci sono
 * `spec/` né `openspec/` e nessun formato riconosce i suoi file, prima di mostrare il progetto. Si sceglie una
 * cartella del progetto, o il progetto stesso; la scelta si salva sul server, che riapre il progetto.
 */
@Component({
  selector: 'app-documents-chooser',
  imports: [HlmAlert, HlmButton, HlmSpinner],
  template: `
    <section class="chooser" data-testid="documents" [attr.aria-label]="t().documents.title">
      <h2>{{ t().documents.title }}</h2>
      <p>{{ t().documents.question }}</p>
      @if (listing(); as l) {
        <div class="path">
          <button
            hlmBtn
            variant="outline"
            size="icon-sm"
            [attr.aria-label]="t().picker.parent"
            [disabled]="!l.path"
            (click)="path.set(parent(l.path))"
          >
            ↑
          </button>
          <code>{{ l.path ? l.path + '/' : './' }}</code>
        </div>
        <ul class="folders">
          @for (f of l.folders; track f) {
            <li>
              <button type="button" (click)="path.set(join(l.path, f))">{{ f }}</button>
            </li>
          } @empty {
            <li class="empty">{{ t().picker.noSubfolders }}</li>
          }
        </ul>
        <button hlmBtn class="justify-self-start" [disabled]="saving()" (click)="save(l.path)">
          @if (saving()) {
            <hlm-spinner [aria-label]="t().loading" />
          }
          {{ t().documents.choose }}
        </button>
      } @else if (folders.error()) {
        <div hlmAlert variant="destructive">{{ t().picker.listFailed }}</div>
      }
      @if (error(); as e) {
        <div hlmAlert variant="destructive" role="alert">{{ t().documents.failed(e) }}</div>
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
    p {
      margin: 0;
    }
    .path {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .folders {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 50vh;
      overflow: auto;
      border: 1px solid var(--border);
      border-radius: 6px;
    }
    .folders button {
      all: unset;
      display: block;
      width: 100%;
      box-sizing: border-box;
      padding: 0.35rem 0.75rem;
      cursor: pointer;
    }
    .folders button:hover {
      background: var(--accent);
    }
    .empty {
      padding: 0.35rem 0.75rem;
      color: var(--muted-foreground);
    }
  `,
})
export class DocumentsChooser {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;

  readonly chosen = output<ProjectInfo>();

  /** La cartella mostrata, relativa al progetto; `''` è il progetto. */
  protected readonly path = signal('');
  protected readonly folders = httpResource<ProjectFolderListing>(() => ({
    url: '/api/project/folders',
    params: { path: this.path() },
  }));
  protected readonly listing = computed(() =>
    this.folders.hasValue() ? this.folders.value() : undefined,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  protected join(parent: string, name: string): string {
    return parent ? `${parent}/${name}` : name;
  }

  protected parent(path: string): string {
    return path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  }

  protected save(path: string): void {
    this.saving.set(true);
    this.error.set(undefined);
    this.http
      // La risposta diventa il progetto mostrato: la descrizione del formato deve essere nella lingua dell'interfaccia.
      .put<ProjectInfo>(
        '/api/documents',
        { folder: path || '.' } satisfies DocumentsChoiceRequest,
        { params: { lang: this.i18n.lang() } },
      )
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
