import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges Tailwind classes: between two conflicting classes (e.g. `h-8` and `h-10`) the last one stays. The components
 * use it in a `computed` applied with a host `[class]` binding, instead of Spartan's `classes()` function, which
 * observes with a `MutationObserver` the class changes of the whole page (ADR-011 D3).
 */
export function hlm(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
