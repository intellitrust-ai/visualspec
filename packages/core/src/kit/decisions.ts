// Il kit di lettura: le forme delle decisioni (format-archcentric.md, sezione 4.4), comuni ai formati che hanno decisioni scritte
// in una sezione (gli ADR del formato architecture-centric, il design di una change di OpenSpec).

import type { Token } from 'markdown-it';
import type { Heading, Parsed } from './parse';
import { numberedTitle, plainText } from './text';

/** Una decisione trovata in un documento, prima di diventare un elemento del suo formato. */
export interface DecisionPart {
  /** Titolo che apre la decisione, per le decisioni scritte come titolo: dopo può esserci un blocco di attributi. */
  heading?: Heading;
  number: number;
  title: string;
  summary?: string;
  /** Prima riga del testo della decisione (da 0): dopo il titolo, se la decisione ne ha uno. */
  textStart: number;
  /** Riga da 1 in cui inizia. */
  line: number;
  lineStart: number;
  lineEnd: number;
}

/** Le righe di una sezione: quella del titolo (da 0) e quella in cui finisce, esclusa. */
export interface SectionLines {
  lineStart: number;
  lineEnd: number;
}

const DECISION_TITLE = /^D(\d+)(?!\d)(.*)$/iu;

/** Il numero e il titolo di un titolo di decisione `Dn - Titolo` (format-archcentric.md, sezione 4.4). */
export const decisionTitle = (t: string) => numberedTitle(DECISION_TITLE, t);

/** La decisione aperta da un titolo, fino alla riga `end`. */
export const headingDecision = (
  h: Heading,
  number: number,
  title: string,
  end: number,
): DecisionPart => ({
  heading: h,
  number,
  title,
  textStart: h.line + 1,
  line: h.line + 1,
  lineStart: h.line,
  lineEnd: end,
});

/**
 * Le decisioni nel corpo di una sezione: le voci degli elenchi numerati, oppure il testo libero come una sola
 * decisione. Un elenco interrotto (ad esempio da un blocco di codice) continua solo se riprende la numerazione; uno
 * che non la riprende non contiene decisioni, e `gap` riceve il numero dopo cui si interrompe e la riga (da 1) del
 * nuovo elenco (format-archcentric.md, sezione 4.4). Le voci hanno il numero scritto (`written`, come in un ADR), oppure quello
 * con cui si mostrano, contate dalla prima (`shown`: `1.` su ogni voce dà 1, 2, 3; ADR-014 D2).
 */
export function bodyDecisions(
  p: Parsed,
  s: SectionLines,
  gap: (after: number, line: number) => void,
  numbering: 'written' | 'shown' = 'written',
): DecisionPart[] {
  const inSection = (t: Token) =>
    t.level === 0 && !!t.map && t.map[0] > s.lineStart && t.map[0] < s.lineEnd;
  const parts: DecisionPart[] = [];
  let lists = 0;
  for (let i = 0; i < p.tokens.length; i++) {
    const open = p.tokens[i]!;
    if (open.type !== 'ordered_list_open' || !inSection(open)) continue;
    const items = listItems(p, i, numbering);
    lists++;
    const last = parts[parts.length - 1];
    if (last && items[0]?.number !== last.number + 1) {
      gap(last.number, open.map![0] + 1);
      continue;
    }
    parts.push(...items);
  }
  if (lists > 0) return parts;

  const content = p.tokens.filter((t) => inSection(t) && t.type !== 'heading_open');
  if (content.length === 0) return [];
  const first = p.tokens.find(
    (t) => t.type === 'inline' && t.map && t.map[0] > s.lineStart && t.map[0] < s.lineEnd,
  );
  return [
    {
      number: 1,
      title: '',
      summary: summary(first),
      textStart: s.lineStart + 1,
      line: s.lineStart + 1,
      lineStart: s.lineStart,
      lineEnd: s.lineEnd,
    },
  ];
}

/** Voci di primo livello dell'elenco numerato che si apre al token `start`, con il numero scritto o quello mostrato. */
function listItems(p: Parsed, start: number, numbering: 'written' | 'shown'): DecisionPart[] {
  const parts: DecisionPart[] = [];
  const first = Number(p.tokens[start]!.attrGet('start') ?? 1);
  for (let i = start + 1; i < p.tokens.length; i++) {
    const t = p.tokens[i]!;
    if (t.type === 'ordered_list_close' && t.level === 0) break;
    if (t.type !== 'list_item_open' || t.level !== 1 || !t.map) continue;
    const written = numbering === 'written' ? Number.parseInt(t.info, 10) : NaN;
    const n = Number.isNaN(written) ? first + parts.length : written;
    const inline = p.tokens.slice(i, i + 4).find((x) => x.type === 'inline');
    parts.push({
      number: n,
      title: '',
      summary: summary(inline),
      textStart: t.map[0],
      line: t.map[0] + 1,
      lineStart: t.map[0],
      lineEnd: t.map[1],
    });
  }
  return parts;
}

/** L'inizio del testo di una decisione senza titolo, al più 160 caratteri. */
export function summary(inline: Token | undefined): string | undefined {
  const t = plainText(inline);
  if (!t) return undefined;
  return t.length > 160 ? `${t.slice(0, 157).trimEnd()}…` : t;
}
