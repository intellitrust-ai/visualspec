import { Injectable, computed, signal } from '@angular/core';
import type { FormatDescription } from '@visualspec/protocol';
import { formatNotation } from '../graph/notation';

/**
 * The description of the project's format (ADR-012 D3), in the interface language: everything the client knows about a
 * format. The shell sets it from the response of `/api/project`, which is requested again when the language changes.
 */
@Injectable({ providedIn: 'root' })
export class Format {
  /**
   * A description equal to the current one does not change it: the project is reread at every notice, and a new but
   * identical description would redraw the views for nothing.
   */
  readonly description = signal<FormatDescription | undefined>(undefined, {
    equal: (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b),
  });
  readonly notation = computed(() => formatNotation(this.description()));
}

/** A format name as a title, with the first letter in upper case: "requisiti" → "Requisiti". */
export const heading = (text: string): string =>
  text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text;
