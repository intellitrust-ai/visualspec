import markdownIt, { type MarkdownIt } from 'markdown-it';

/**
 * L'unica configurazione di markdown-it del progetto (ADR-006 D1): la stessa istanza serve a costruire il modello e
 * a produrre l'HTML della vista documento, così ciò che è codice per la lettura è codice anche per il rendering.
 */
export function createMarkdown(): MarkdownIt {
  // CommonMark con tabelle e testo barrato, senza HTML grezzo: l'HTML scritto nei documenti viene mostrato come testo.
  return markdownIt('commonmark', { html: false }).enable(['table', 'strikethrough']);
}

/** Testo pronto per la lettura: senza BOM iniziale e con i fine riga `\r\n` trattati come `\n` (ADR-006 D4). */
export function normalizeText(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}
