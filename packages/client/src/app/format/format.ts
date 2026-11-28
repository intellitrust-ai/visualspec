import { Injectable, computed, signal } from '@angular/core';
import type { FormatDescription } from '@visualspec/protocol';
import { formatNotation } from '../graph/notation';

/**
 * La descrizione del formato del progetto (ADR-012 D3), nella lingua dell'interfaccia: tutto ciò che il client sa di
 * un formato. La imposta il guscio dalla risposta di `/api/project`, che si richiede quando la lingua cambia.
 */
@Injectable({ providedIn: 'root' })
export class Format {
  /**
   * Una descrizione uguale a quella che c'è non la cambia: il progetto si rilegge a ogni notifica, e una descrizione
   * nuova ma identica farebbe ridisegnare le viste per niente.
   */
  readonly description = signal<FormatDescription | undefined>(undefined, {
    equal: (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b),
  });
  readonly notation = computed(() => formatNotation(this.description()));
}

/** Un nome del formato come titolo, con la prima lettera maiuscola: "requisiti" → "Requisiti". */
export const heading = (text: string): string =>
  text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text;
