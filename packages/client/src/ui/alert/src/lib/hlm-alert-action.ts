import { computed, Directive, input } from '@angular/core';
import { hlm } from '@spartan-ng/helm/utils';
import type { ClassValue } from 'clsx';

@Directive({
  selector: '[hlmAlertAction]',
  exportAs: 'hlmAlertAction',
  host: {
    '[class]': '_computedClass()',
    'data-slot': 'alert-action',
  },
})
export class HlmAlertAction {
  public readonly userClass = input<ClassValue>('', { alias: 'class' });
  protected readonly _computedClass = computed(() =>
    hlm('absolute end-3 top-2.5', this.userClass()),
  );
}
