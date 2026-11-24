import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { SearchResult } from '@visualspec/protocol';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { Dismiss } from '../content/dismiss';
import { I18n } from '../i18n';
import { Search } from './search';

/** La casella della ricerca (Requisito 11), con i risultati in un pannello sotto la casella. */
@Component({
  selector: 'app-search-box',
  imports: [Dismiss, HlmSpinner],
  host: { class: 'relative block' },
  template: `
    <div [appDismiss]="open()" (dismiss)="open.set(false)">
      <input
        #box
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-controls="search-results"
        [attr.aria-expanded]="showPanel()"
        class="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-md border px-2.5 text-sm outline-none focus-visible:ring-3"
        [placeholder]="t().search.placeholder"
        [attr.aria-label]="t().search.label"
        [value]="search.query()"
        (input)="type($any($event.target).value)"
        (focus)="open.set(true)"
        (keydown.arrowdown)="move($event, 0)"
        (keydown.enter)="enter()"
      />
      @if (showPanel()) {
        <div
          id="search-results"
          class="panel"
          role="listbox"
          [attr.aria-label]="t().search.label"
          data-testid="search-results"
        >
          @if (search.loading() && !search.results().length) {
            <hlm-spinner class="mx-auto my-3 block size-5" [aria-label]="t().loading" />
          } @else if (!search.results().length) {
            <p class="text-muted-foreground px-3 py-2 text-sm">{{ t().search.none }}</p>
          } @else {
            <p class="text-muted-foreground px-3 pt-1.5 pb-1 text-xs">
              {{ t().search.results(search.results().length) }}
            </p>
            @for (r of search.results(); track r.id; let i = $index) {
              <button
                class="result"
                role="option"
                aria-selected="false"
                [attr.data-id]="r.id"
                (click)="pick(r)"
                (keydown.arrowdown)="move($event, i + 1)"
                (keydown.arrowup)="move($event, i - 1)"
              >
                <span class="font-semibold">{{ r.header }}</span>
                <span class="truncate">{{ r.title }}</span>
                @if (r.excerpt) {
                  <span class="excerpt">{{ r.excerpt }}</span>
                }
              </button>
            }
          }
        </div>
      }
    </div>
  `,
  styles: `
    .panel {
      position: absolute;
      z-index: 20;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      min-width: 22rem;
      max-height: 70vh;
      overflow: auto;
      background: var(--background);
      border: 1px solid var(--border);
      border-radius: 8px;
      box-shadow: 0 8px 24px var(--vs-shadow);
      padding-bottom: 0.25rem;
    }
    .result {
      display: grid;
      grid-template-columns: auto 1fr;
      column-gap: 0.5rem;
      width: 100%;
      text-align: left;
      padding: 0.3rem 0.75rem;
      font-size: 0.85rem;
      cursor: pointer;
      outline: none;
    }
    .result:hover,
    .result:focus-visible {
      background: var(--accent);
    }
    .excerpt {
      grid-column: 1 / -1;
      color: var(--muted-foreground);
      font-size: 0.78rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class SearchBox {
  /** Un risultato scelto: si apre l'elemento. */
  readonly choose = output<SearchResult>();

  protected readonly search = inject(Search);
  protected readonly t = inject(I18n).t;
  protected readonly open = signal(false);
  protected readonly showPanel = computed(() => this.open() && !!this.search.query().trim());

  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** Invio sceglie il primo risultato del testo scritto: se la ricerca non è ancora partita, parte subito. */
  private readonly pending = signal(false);

  constructor() {
    effect(() => {
      if (!this.pending() || !this.search.settled()) return;
      this.pending.set(false);
      untracked(() => this.pick(this.search.results()[0]));
    });
  }

  protected type(text: string): void {
    this.pending.set(false);
    this.search.query.set(text);
    this.open.set(true);
  }

  protected enter(): void {
    if (!this.search.query().trim()) return;
    this.search.flush();
    this.pending.set(true);
  }

  protected pick(r: SearchResult | undefined): void {
    if (!r) return;
    this.open.set(false);
    this.choose.emit(r);
  }

  /** Le frecce passano tra la casella e i risultati. */
  protected move(e: Event, index: number): void {
    e.preventDefault();
    const items = this.host.querySelectorAll<HTMLElement>('.result');
    if (index < 0) this.box().nativeElement.focus();
    else items[Math.min(index, items.length - 1)]?.focus();
  }
}
