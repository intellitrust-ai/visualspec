import { computed, Directive, input } from '@angular/core';
import { hlm } from '@spartan-ng/helm/utils';
import type { ClassValue } from 'clsx';

@Directive({
  selector: '[hlmAlertTitle]',
  exportAs: 'hlmAlertTitle',
  host: {
    '[class]': '_computedClass()',
    'data-slot': 'alert-title',
  },
})
export class HlmAlertTitle {
  public readonly userClass = input<ClassValue>('', { alias: 'class' });
  protected readonly _computedClass = computed(() =>
    hlm(
      'font-medium group-has-[>ng-icon]/alert:col-start-2 [&_a]:hover:text-foreground [&_a]:underline [&_a]:underline-offset-3',
      this.userClass(),
    ),
  );
}
