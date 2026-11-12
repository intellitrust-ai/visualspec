import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, output, signal } from '@angular/core';
import type {
  ErrorResponse,
  FolderListing,
  OpenProjectRequest,
  ProjectInfo,
} from '@visualspec/protocol';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { I18n } from '../i18n';

/** Il selettore della cartella del progetto, quando il comando è avviato senza cartella (ADR-002 D2). */
@Component({
  selector: 'app-folder-picker',
  imports: [Button, Message],
  template: `
    <section class="picker">
      <h2>{{ t().picker.title }}</h2>
      @if (folders(); as l) {
        <div class="path">
          <p-button
            size="small"
            severity="secondary"
            label="↑"
            [ariaLabel]="t().picker.parent"
            [disabled]="!l.parent"
            (onClick)="path.set(l.parent ?? undefined)"
          />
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
        <p-button [label]="t().picker.open" [loading]="opening()" (onClick)="openFolder(l.path)" />
      } @else if (listing.error()) {
        <p-message severity="error">{{ t().picker.listFailed }}</p-message>
      }
      @if (error(); as e) {
        <p-message severity="error">{{ e }}</p-message>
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
      color: var(--p-text-muted-color);
      font-size: 0.85rem;
    }
    .folders {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 50vh;
      overflow: auto;
      border: 1px solid var(--p-content-border-color);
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
      background: var(--p-content-hover-background);
    }
    .empty {
      padding: 0.35rem 0.75rem;
      color: var(--p-text-muted-color);
    }
  `,
})
export class FolderPicker {
  private readonly http = inject(HttpClient);
  readonly opened = output<ProjectInfo>();
  protected readonly t = inject(I18n).t;

  protected readonly path = signal<string | undefined>(undefined);
  protected readonly listing = httpResource<FolderListing>(() => {
    const path = this.path();
    return { url: '/api/folders', ...(path ? { params: { path } } : {}) };
  });
  protected readonly folders = computed(() =>
    this.listing.hasValue() ? this.listing.value() : undefined,
  );
  protected readonly opening = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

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
        this.error.set((e.error as ErrorResponse | null)?.error ?? this.t().picker.openFailed);
      },
    });
  }
}
