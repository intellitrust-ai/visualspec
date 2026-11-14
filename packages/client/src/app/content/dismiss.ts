import { Directive, ElementRef, inject, input, output } from '@angular/core';

/**
 * Per i pannelli che si aprono sopra la pagina (ricerca, filtri, avvisi): `dismiss` arriva con un clic fuori
 * dall'elemento o con Esc, solo mentre il pannello è aperto (`appDismiss`).
 */
@Directive({
  selector: '[appDismiss]',
  host: {
    '(document:pointerdown)': 'outside($event)',
    '(document:keydown.escape)': 'escape()',
  },
})
export class Dismiss {
  readonly open = input(false, { alias: 'appDismiss' });
  readonly dismiss = output<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected outside(e: Event): void {
    if (this.open() && !this.host.contains(e.target as Node | null)) this.dismiss.emit();
  }

  protected escape(): void {
    if (this.open()) this.dismiss.emit();
  }
}
