import { planId } from './ids';
import { readBody } from './elements';
import { linesText, type Heading, type Parsed } from './structure';
import { planTitle } from './text';
import type { PlanElement, Warning } from './types';

/** Un file di piano (format.md, sezione 7): titolo, intestazione con gli attributi, testo libero. */
export function readPlanFile(p: Parsed, path: string, number: number, warnings: Warning[]) {
  const id = planId(number);
  const h1 = p.headings.find((h) => h.level === 1);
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
    const t = planTitle(h1.text);
    if (t) {
      title = t.title;
      if (+t.number !== number) {
        warnings.push({
          kind: 'numero-diverso',
          message: `Il titolo indica ${planId(+t.number)}, il nome del file ${id}: vale ${id}`,
          path,
          line: h1.line + 1,
          element: id,
        });
      }
    }
  }
  const open: Heading = h1 ?? { level: 1, line: 0, index: -1, text: '' };
  const body = readBody(p, open, p.lineCount, { fileKind: 'plan-file', path }, path, id, warnings);
  const plan: PlanElement = {
    kind: 'plan',
    id,
    number,
    title,
    path,
    line: open.line + 1,
    lineStart: open.line,
    lineEnd: p.lineCount,
    text: linesText(p, h1 ? h1.line + 1 : 0, p.lineCount),
    attributes: body.attributes,
    references: body.references,
    ...(body.status ? { status: body.status } : {}),
    ...(body.date ? { date: body.date } : {}),
  };
  return { elements: [plan] };
}
