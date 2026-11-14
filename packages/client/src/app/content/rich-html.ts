import { Directive, ElementRef, effect, inject, input, output, signal } from '@angular/core';
import DOMPurify from 'dompurify';

/**
 * L'HTML dei documenti, ripulito prima di inserirlo nella pagina (ADR-005). Il server lo produce già senza l'HTML
 * scritto nei documenti (ADR-006 D1): questa è la seconda protezione. Restano gli attributi `data-*` dei riferimenti,
 * degli elementi e dei diagrammi (`DocumentResponse` in protocol) e `target` dei link esterni.
 */
export function cleanHtml(html: string): string {
  return DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });
}

/**
 * Inserisce l'HTML di un documento o di un elemento, ripulito, e trasforma i clic sui link (Requisito 4.3): un
 * riferimento porta all'elemento citato, un link a un file del progetto alla sua vista documento, un link esterno si
 * apre in un'altra scheda. Gli altri link non cambiano l'indirizzo della pagina, che è il luogo dell'utente.
 */
@Directive({
  selector: '[appRichHtml]',
  host: { '(click)': 'click($event)' },
})
export class RichHtml {
  readonly html = input.required<string>({ alias: 'appRichHtml' });
  /** Un riferimento risolto: l'identificatore dell'elemento citato. */
  readonly ref = output<string>();
  /** Un link a un altro file del progetto: il suo percorso. */
  readonly file = output<string>();
  /** Cresce a ogni inserimento: chi decora il contenuto lo legge per sapere che il contenuto è cambiato. */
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
