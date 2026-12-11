import markdownIt, { type MarkdownIt } from 'markdown-it';
import { allowedHtml } from './html';

/**
 * The project's only markdown-it configuration (ADR-006 D1): the same instance builds the model and produces the
 * document view's HTML, so what is code for reading is code for rendering too.
 */
export function createMarkdown(): MarkdownIt {
  // CommonMark with tables and strikethrough. Of the HTML written in documents only the allowed tags are recognised
  // (ADR-006 D6): the others stay text.
  const md = markdownIt('commonmark', { html: true }).enable(['table', 'strikethrough']);
  allowedHtml(md);
  return md;
}

/** Text ready for reading: without a leading BOM and with `\r\n` line endings treated as `\n` (ADR-006 D4). */
export function normalizeText(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}
