import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import type { FolderListing, OpenProjectRequest, ProjectInfo } from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { I18n, failureReason } from '../i18n';

/**
 * The project folder picker, when the command is started without a folder or after closing a project (ADR-002 D2;
 * Requirement 7).
 */
@Component({
  selector: 'app-folder-picker',
  imports: [HlmAlert, HlmButton, HlmSpinner],
  template: `
    <section class="picker">
      <h2>{{ t().picker.title }}</h2>
      @if (folders(); as l) {
        <div class="path">
          <button
            hlmBtn
            variant="outline"
            size="icon-sm"
            [attr.aria-label]="t().picker.parent"
            [disabled]="!l.parent"
            (click)="path.set(l.parent ?? undefined)"
          >
            ↑
          </button>
          <code>{{ l.path }}</code>
          @if (l.hasSpec) {
            <span class="hint">{{ t().picker.contains }} <code>spec/</code></span>
          }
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
        <button
          hlmBtn
          class="justify-self-start"
          [disabled]="opening()"
          (click)="openFolder(l.path)"
        >
          @if (opening()) {
            <hlm-spinner [aria-label]="t().loading" />
          }
          {{ t().picker.open }}
        </button>
      } @else if (listing.error()) {
        <div hlmAlert variant="destructive">{{ t().picker.listFailed }}</div>
      }
      @if (error(); as e) {
        <div hlmAlert variant="destructive">{{ t().picker.openFailed(reason(e)) }}</div>
      }
    </section>
  `,
  styles: `
    .picker {
      max-width: 44rem;
      margin: 2rem auto;
      display: grid;
      gap: 0.75rem;
    }
    h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    .path {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .hint {
      color: var(--muted-foreground);
      font-size: 0.85rem;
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
export class FolderPicker {
  private readonly http = inject(HttpClient);
  readonly opened = output<ProjectInfo>();
  protected readonly t = inject(I18n).t;

  /** The folder to start from; without it, the one the command was started in. */
  readonly start = input<string | undefined>(undefined);
  protected readonly path = linkedSignal(() => this.start());
  protected readonly listing = httpResource<FolderListing>(() => {
    const path = this.path();
    return { url: '/api/folders', ...(path ? { params: { path } } : {}) };
  });
  protected readonly folders = computed(() =>
    this.listing.hasValue() ? this.listing.value() : undefined,
  );
  protected readonly opening = signal(false);
  protected readonly error = signal<HttpErrorResponse | undefined>(undefined);

  /** Said when shown, so that it follows the interface language. */
  protected reason(e: HttpErrorResponse): string {
    return failureReason(e, this.t());
  }

  protected join(parent: string, name: string): string {
    const sep = parent.includes('\\') && !parent.includes('/') ? '\\' : '/';
    return parent.endsWith(sep) ? parent + name : parent + sep + name;
  }

  protected openFolder(folder: string): void {
    this.opening.set(true);
    this.error.set(undefined);
    this.http.post<ProjectInfo>('/api/project', { folder } satisfies OpenProjectRequest).subscribe({
      next: (info) => {
        this.opening.set(false);
        this.opened.emit(info);
      },
      error: (e: HttpErrorResponse) => {
        this.opening.set(false);
        this.error.set(e);
      },
    });
  }
}
