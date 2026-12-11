import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, output, signal } from '@angular/core';
import type {
  DocumentsChoiceRequest,
  ProjectFolderListing,
  ProjectInfo,
} from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { I18n, failureReason } from '../i18n';

/**
 * Choosing the documents folder (Requirement 8.1; ADR-012 D4): when the project folder has neither `spec/` nor
 * `openspec/` and no format recognises its files, before showing the project. A project folder is chosen, or the
 * project itself; the choice is saved on the server, which reopens the project.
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
        <div hlmAlert variant="destructive" role="alert">{{ t().documents.failed(reason(e)) }}</div>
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

  /** The shown folder, relative to the project; `''` is the project. */
  protected readonly path = signal('');
  protected readonly folders = httpResource<ProjectFolderListing>(() => ({
    url: '/api/project/folders',
    params: { path: this.path() },
  }));
  protected readonly listing = computed(() =>
    this.folders.hasValue() ? this.folders.value() : undefined,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<HttpErrorResponse | undefined>(undefined);

  /** Said when shown, so that it follows the interface language. */
  protected reason(e: HttpErrorResponse): string {
    return failureReason(e, this.t());
  }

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
      // The answer becomes the shown project: the format description must be in the interface language.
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
          this.error.set(e);
        },
      });
  }
}
