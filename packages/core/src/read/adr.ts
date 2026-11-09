import type { Token } from 'markdown-it';
import { adrId, decisionId } from './ids';
import { readBody } from './elements';
import type { RefContext } from './references';
import { levelOneExtrasAsTwo } from './requirements';
import { endOf, type Heading, type Parsed } from './structure';
import { adrTitle, decisionTitle, plainText, sectionType } from './text';
import type { AdrElement, DecisionElement, Section, Warning } from './types';

type Read = { elements: (AdrElement | DecisionElement)[] };

/** Un file di ADR (format.md, sezioni 4.1-4.4): il numero viene dal nome del file. */
export function readAdrFile(p: Parsed, path: string, number: number, warnings: Warning[]): Read {
  const id = adrId(number);
  const headings = levelOneExtrasAsTwo(p, path, warnings, id);
  const h1 = headings.find((h) => h.level === 1);
  let title = h1?.text ?? '';
  if (!h1) {
    warnings.push({
      kind: 'titolo-mancante',
      message: `Il file di ${id} non ha un titolo di livello 1`,
      path,
      line: 1,
      element: id,
    });
  } else {
    const t = adrTitle(h1.text);
    if (t) {
      title = t.title;
      if (+t.number !== number) {
        warnings.push({
          kind: 'numero-diverso',
          message: `Il titolo indica ${adrId(+t.number)}, il nome del file ${id}: vale ${id}`,
          path,
          line: h1.line + 1,
          element: id,
        });
      }
    }
  }
  const open: Heading = h1 ?? { level: 1, line: 0, index: -1, text: '' };
  const inner = headings.filter((h) => h.level > 1);
  return {
    elements: readAdr(p, path, number, title, open, p.lineCount, inner, 1, 'adr-file', warnings),
  };
}

/**
 * `decisions.md` (format.md, sezione 4.5): un ADR per titolo di livello 2, che contiene il numero; dentro l'ADR tutti
 * i titoli sono abbassati di un livello.
 */
export function readDecisionsFile(p: Parsed, path: string, warnings: Warning[]) {
  const title = p.headings.find((h) => h.level === 1)?.text;
  const elements: (AdrElement | DecisionElement)[] = [];
  const level2 = p.headings.filter((h) => h.level === 2);
  for (const h of level2) {
    const t = adrTitle(h.text);
    if (!t) {
      warnings.push({
        kind: 'titolo-non-riconosciuto',
        message: `"${h.text}" non è il titolo di un ADR con il suo numero: la sezione è ignorata`,
        path,
        line: h.line + 1,
      });
      continue;
    }
    const end = endOf(p, p.headings, p.headings.indexOf(h));
    const inner = p.headings.filter((x) => x.line > h.line && x.line < end);
    elements.push(...readAdr(p, path, +t.number, t.title, h, end, inner, 2, 'decisions', warnings));
  }
  return { title, elements };
}

interface DecisionPart {
  number: number;
  title: string;
  summary?: string;
  line: number;
  lineStart: number;
  lineEnd: number;
}

function readAdr(
  p: Parsed,
  path: string,
  number: number,
  title: string,
  open: Heading,
  end: number,
  inner: Heading[],
  base: number,
  fileKind: 'adr-file' | 'decisions',
  warnings: Warning[],
): (AdrElement | DecisionElement)[] {
  const id = adrId(number);
  const ctx: RefContext = { fileKind, adr: number };
  const sectionLevel = base + 1;
  const subLevel = base + 2;

  // Sezioni (titoli di livello base+1) e decisioni scritte come titoli.
  const sections: Section[] = [];
  const headingDecisions: (DecisionPart & { inAddendum: boolean })[] = [];
  let current: Section | undefined;
  inner.forEach((h) => {
    const hEnd = endIn(inner, h, end);
    if (h.level === sectionLevel) {
      const d = decisionTitle(h.text);
      if (d) {
        current = undefined;
        headingDecisions.push({
          number: +d.number,
          title: d.title,
          line: h.line + 1,
          lineStart: h.line,
          lineEnd: hEnd,
          inAddendum: false,
        });
        return;
      }
      current = {
        type: sectionType(h.text),
        title: h.text,
        line: h.line + 1,
        lineStart: h.line,
        lineEnd: hEnd,
      };
      sections.push(current);
    } else if (h.level === subLevel) {
      const d = decisionTitle(h.text);
      if (d) {
        headingDecisions.push({
          number: +d.number,
          title: d.title,
          line: h.line + 1,
          lineStart: h.line,
          lineEnd: hEnd,
          inAddendum: current?.type === 'addendum',
        });
      }
    }
  });

  // Se ci sono decisioni scritte come titoli fuori dagli addendum, le decisioni sono solo i titoli; altrimenti
  // valgono l'elenco numerato o il testo libero della sezione delle decisioni, più i titoli degli addendum
  // (format.md, sezioni 4.3 e 4.4).
  let parts: DecisionPart[];
  if (headingDecisions.some((d) => !d.inAddendum)) {
    parts = headingDecisions;
  } else {
    const section = sections.find((s) => s.type === 'decisioni');
    parts = [...(section ? bodyDecisions(p, section) : []), ...headingDecisions];
  }

  const decisions: DecisionElement[] = [];
  const seen = new Set<number>();
  for (const d of parts) {
    const did = decisionId(number, d.number);
    if (seen.has(d.number)) {
      warnings.push({
        kind: 'decisione-duplicata',
        message: `${did} compare più volte: vale la prima`,
        path,
        line: d.line,
        element: did,
      });
      continue;
    }
    seen.add(d.number);
    const h: Heading = { level: 0, line: d.lineStart, index: -1, text: '' };
    const body = readBody(p, h, d.lineEnd, ctx, path, did, warnings);
    decisions.push({
      kind: 'decision',
      id: did,
      adr: id,
      number: d.number,
      title: d.title,
      ...(d.summary ? { summary: d.summary } : {}),
      path,
      line: d.line,
      lineStart: d.lineStart,
      lineEnd: d.lineEnd,
      attributes: [],
      references: body.references,
    });
  }

  const body = readBody(p, open, end, ctx, path, id, warnings, {
    priority: false,
    exclude: decisions.map((d) => [d.lineStart, d.lineEnd] as [number, number]),
  });
  const adr: AdrElement = {
    kind: 'adr',
    id,
    number,
    title,
    path,
    line: open.line + 1,
    lineStart: open.line,
    lineEnd: end,
    attributes: body.attributes,
    references: body.references,
    ...(body.status ? { status: body.status } : {}),
    ...(body.date ? { date: body.date } : {}),
    sections,
    decisions: decisions.map((d) => d.id),
  };
  return [adr, ...decisions];
}

function endIn(inner: Heading[], h: Heading, end: number): number {
  const i = inner.indexOf(h);
  for (let k = i + 1; k < inner.length; k++) if (inner[k]!.level <= h.level) return inner[k]!.line;
  return end;
}

/** Decisioni nel corpo della sezione delle decisioni: le voci del primo elenco numerato, oppure il testo libero. */
function bodyDecisions(p: Parsed, s: Section): DecisionPart[] {
  const blocks = p.tokens.filter(
    (t) => t.level === 0 && t.map && t.map[0] > s.lineStart && t.map[0] < s.lineEnd,
  );
  const listIndex = p.tokens.findIndex(
    (t) =>
      t.type === 'ordered_list_open' &&
      t.level === 0 &&
      t.map &&
      t.map[0] > s.lineStart &&
      t.map[0] < s.lineEnd,
  );
  if (listIndex >= 0) {
    const parts: DecisionPart[] = [];
    for (let i = listIndex + 1; i < p.tokens.length; i++) {
      const t = p.tokens[i]!;
      if (t.type === 'ordered_list_close' && t.level === 0) break;
      if (t.type !== 'list_item_open' || t.level !== 1 || !t.map) continue;
      const n = Number.parseInt(t.info, 10) || parts.length + 1;
      const first = p.tokens.slice(i, i + 4).find((x) => x.type === 'inline');
      parts.push({
        number: n,
        title: '',
        summary: summary(first),
        line: t.map[0] + 1,
        lineStart: t.map[0],
        lineEnd: t.map[1],
      });
    }
    return parts;
  }
  const content = blocks.filter((t) => t.type !== 'heading_open');
  if (content.length === 0) return [];
  const first = p.tokens.find(
    (t) => t.type === 'inline' && t.map && t.map[0] > s.lineStart && t.map[0] < s.lineEnd,
  );
  return [
    {
      number: 1,
      title: '',
      summary: summary(first),
      line: s.line,
      lineStart: s.lineStart,
      lineEnd: s.lineEnd,
    },
  ];
}

function summary(inline: Token | undefined): string | undefined {
  const t = plainText(inline);
  if (!t) return undefined;
  return t.length > 160 ? `${t.slice(0, 157).trimEnd()}…` : t;
}
