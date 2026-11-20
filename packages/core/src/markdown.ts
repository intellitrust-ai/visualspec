import markdownIt, { type MarkdownIt } from 'markdown-it';
import { allowedHtml } from './html';

/**
 * L'unica configurazione di markdown-it del progetto (ADR-006 D1): la stessa istanza serve a costruire il modello e
 * a produrre l'HTML della vista documento, così ciò che è codice per la lettura è codice anche per il rendering.
 */
export function createMarkdown(): MarkdownIt {
  // CommonMark con tabelle e testo barrato. Dell'HTML scritto nei documenti si riconoscono solo i tag ammessi
  // (ADR-006 D6): gli altri restano testo.
  const md = markdownIt('commonmark', { html: true }).enable(['table', 'strikethrough']);
  allowedHtml(md);
  return md;
}

/** Testo pronto per la lettura: senza BOM iniziale e con i fine riga `\r\n` trattati come `\n` (ADR-006 D4). */
export function normalizeText(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}
