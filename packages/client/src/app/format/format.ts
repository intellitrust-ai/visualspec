import { Injectable, computed, signal } from '@angular/core';
import type { FormatDescription } from '@visualspec/protocol';
import { formatNotation } from '../graph/notation';

/**
 * La descrizione del formato del progetto (ADR-012 D3), nella lingua dell'interfaccia: tutto ciò che il client sa di
 * un formato. La imposta il guscio dalla risposta di `/api/project`, che si richiede quando la lingua cambia.
 */
@Injectable({ providedIn: 'root' })
export class Format {
  readonly description = signal<FormatDescription | undefined>(undefined);
  readonly notation = computed(() => formatNotation(this.description()));
}

/** Un nome del formato come titolo, con la prima lettera maiuscola: "requisiti" → "Requisiti". */
export const heading = (text: string): string =>
  text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text;
