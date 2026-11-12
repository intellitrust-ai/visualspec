import { computed, Directive, input } from '@angular/core';
import { hlm } from '@spartan-ng/helm/utils';
import type { ClassValue } from 'clsx';

@Directive({
  selector: '[hlmAlertDescription]',
  exportAs: 'hlmAlertDescription',
  host: {
    '[class]': '_computedClass()',
    'data-slot': 'alert-description',
  },
})
export class HlmAlertDescription {
  public readonly userClass = input<ClassValue>('', { alias: 'class' });
  protected readonly _computedClass = computed(() =>
    hlm(
      'text-muted-foreground text-sm text-balance md:text-pretty [&_p:not(:last-child)]:mb-4 [&_a]:hover:text-foreground [&_a]:underline [&_a]:underline-offset-3',
      this.userClass(),
    ),
  );
}
