import { Directive, ElementRef, inject, input, output } from '@angular/core';

/**
 * For the panels that open above the page (search, filters, warnings): `dismiss` arrives with a click outside the
 * element or with Esc, only while the panel is open (`appDismiss`).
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
