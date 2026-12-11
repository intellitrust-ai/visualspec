import { Directive, ElementRef, effect, inject, input, output, signal } from '@angular/core';
import DOMPurify from 'dompurify';

/**
 * The documents' HTML, cleaned before inserting it into the page (ADR-005). The server already produces it without the
 * HTML written in the documents (ADR-006 D1): this is the second protection. The `data-*` attributes of references,
 * elements and diagrams (`DocumentResponse` in protocol) and `target` of external links stay.
 */
export function cleanHtml(html: string): string {
  return DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });
}

/**
 * Inserts the HTML of a document or an element, cleaned, and turns clicks on links (Requirement 4.3): a reference
 * leads to the cited element, a link to a project file to its document view, an external link opens in another tab.
 * The other links do not change the page address, which is the user's place.
 */
@Directive({
  selector: '[appRichHtml]',
  host: { '(click)': 'click($event)' },
})
export class RichHtml {
  readonly html = input.required<string>({ alias: 'appRichHtml' });
  /** A resolved reference: the identifier of the cited element. */
  readonly ref = output<string>();
  /** A link to another project file: its path. */
  readonly file = output<string>();
  /** Grows at every insertion: whoever decorates the content reads it to know the content changed. */
  readonly version = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => {
      this.host.innerHTML = cleanHtml(this.html());
      this.version.update((v) => v + 1);
    });
  }

  protected click(e: MouseEvent): void {
    const a = (e.target as Element | null)?.closest('a');
    if (!a || !this.host.contains(a)) return;
    const ref = a.getAttribute('data-ref');
    const path = a.getAttribute('data-path');
    if (ref !== null) {
      e.preventDefault();
      if (!a.classList.contains('vs-unresolved')) this.ref.emit(ref);
    } else if (path !== null) {
      e.preventDefault();
      this.file.emit(path);
    } else if (!/^https?:\/\//i.test(a.getAttribute('href') ?? '')) {
      e.preventDefault();
    }
  }
}
