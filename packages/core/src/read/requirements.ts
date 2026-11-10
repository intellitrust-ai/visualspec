import { isPrefix, parseNumber, reqId } from './ids';
import { readBody, type Body } from './elements';
import type { RefContext } from './references';
import { endOf, linesText, type Heading, type Parsed } from './structure';
import { requirementTitle } from './text';
import type { RequirementElement, Warning } from './types';

/** `requirements.md`: un titolo di livello 1, un preambolo e un requisito per titolo di livello 2 (format.md, 3.1). */
export function readRequirementsFile(p: Parsed, path: string, warnings: Warning[]) {
  const title = p.headings.find((h) => h.level === 1)?.text;
  const elements: RequirementElement[] = [];
  const level2 = p.headings.filter((h) => h.level === 2);
  for (const h of level2) {
    const r = readRequirement(p, h, path, warnings, { fileKind: 'requirements', path });
    if (r) elements.push(r);
  }
  return { title, elements: dedupe(elements, path, warnings) };
}

/**
 * `requirements/REQ-N-*.md`: il requisito principale con il titolo di livello 1, poi i suoi figli con i titoli di
 * livello 2 (format.md, sezione 3.6).
 */
export function readRequirementFile(
  p: Parsed,
  path: string,
  number: number[],
  warnings: Warning[],
) {
  const id = reqId(number);
  const ctx: RefContext = { fileKind: 'requirement-file', path };
  const headings = levelOneExtrasAsTwo(p, path, warnings, id);
  const elements: RequirementElement[] = [];

  const h1 = headings.find((h) => h.level === 1);
  const firstChild = headings.find((h) => h.level === 2);
  if (!h1) {
    warnings.push({
      kind: 'titolo-mancante',
      message: `Il file del requisito ${id} non ha un titolo di livello 1`,
      path,
      line: 1,
      element: id,
    });
  }
  let title = h1?.text ?? '';
  const numbered = h1 ? requirementTitle(h1.text) : undefined;
  if (numbered) {
    title = numbered.title;
    if (reqId(parseNumber(numbered.number)) !== id) {
      warnings.push({
        kind: 'numero-diverso',
        message: `Il titolo indica il requisito ${reqId(parseNumber(numbered.number))}, il nome del file ${id}: vale ${id}`,
        path,
        line: h1!.line + 1,
        element: id,
      });
    }
  }
  const mainHeading: Heading = h1 ?? { level: 1, line: 0, index: -1, text: '' };
  const end = firstChild?.line ?? p.lineCount;
  const body = readBody(p, mainHeading, end, ctx, path, id, warnings, { priority: true });
  const text = linesText(p, h1 ? h1.line + 1 : 0, end);
  elements.push(requirement(id, number, title, path, mainHeading.line, end, text, body));

  const level2 = headings.filter((h) => h.level === 2);
  for (const h of level2) {
    const r = readRequirement(p, h, path, warnings, ctx, headings);
    if (!r) continue;
    if (!isPrefix(number, r.number)) {
      warnings.push({
        kind: 'figlio-fuori-dal-file',
        message: `${r.id} non è un discendente di ${id}, che dà il nome al file`,
        path,
        line: r.line,
        element: r.id,
      });
    }
    elements.push(r);
  }
  return { elements: dedupe(elements, path, warnings) };
}

function readRequirement(
  p: Parsed,
  h: Heading,
  path: string,
  warnings: Warning[],
  ctx: RefContext,
  headings = p.headings,
): RequirementElement | undefined {
  const t = requirementTitle(h.text);
  if (!t) {
    warnings.push({
      kind: 'titolo-non-riconosciuto',
      message: `"${h.text}" non è il titolo di un requisito: la sezione è ignorata`,
      path,
      line: h.line + 1,
    });
    return undefined;
  }
  const number = parseNumber(t.number);
  const id = reqId(number);
  const end = endOf(p, headings, headings.indexOf(h));
  const body = readBody(p, h, end, ctx, path, id, warnings, { priority: true });
  return requirement(id, number, t.title, path, h.line, end, linesText(p, h.line + 1, end), body);
}

function requirement(
  id: string,
  number: number[],
  title: string,
  path: string,
  lineStart: number,
  lineEnd: number,
  text: string,
  body: Body,
): RequirementElement {
  return {
    kind: 'requirement',
    id,
    number,
    title,
    path,
    line: lineStart + 1,
    lineStart,
    lineEnd,
    text,
    attributes: body.attributes,
    references: body.references,
    ...(body.status ? { status: body.status } : {}),
    ...(body.priority ? { priority: body.priority } : {}),
  };
}

/** Un titolo di livello 1 dopo il primo conta come titolo di livello 2, con un avviso (Requisiti 1.1 e 2.1). */
export function levelOneExtrasAsTwo(
  p: Parsed,
  path: string,
  warnings: Warning[],
  id: string,
): Heading[] {
  let seen = false;
  return p.headings.map((h) => {
    if (h.level !== 1) return h;
    if (!seen) {
      seen = true;
      return h;
    }
    warnings.push({
      kind: 'titolo-livello-1-in-piu',
      message: `Titolo di livello 1 in più ("${h.text}"): è trattato come titolo di livello 2`,
      path,
      line: h.line + 1,
      element: id,
    });
    return { ...h, level: 2 };
  });
}

function dedupe(elements: RequirementElement[], path: string, warnings: Warning[]) {
  const seen = new Set<string>();
  return elements.filter((e) => {
    if (!seen.has(e.id)) return seen.add(e.id);
    warnings.push({
      kind: 'requisito-duplicato',
      message: `${e.id} compare più volte nel file: vale il primo`,
      path,
      line: e.line,
      element: e.id,
    });
    return false;
  });
}
