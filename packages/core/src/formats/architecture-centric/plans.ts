import { planId } from './ids';
import { readBody } from './elements';
import { presentation } from './roles';
import { linesText, type Heading, type Parsed } from '../../kit/parse';
import { planTitle } from './text';
import type { Warning } from '../../model/types';
import type { PlanElement } from './types';

/** Un file di piano (format-archcentric.md, sezione 7): titolo, intestazione con gli attributi, testo libero. */
export function readPlanFile(p: Parsed, path: string, number: number, warnings: Warning[]) {
  const id = planId(number);
  const h1 = p.headings.find((h) => h.level === 1);
  let title = h1?.text ?? '';
  if (!h1) {
    warnings.push({
      kind: 'titolo-mancante',
      format: true,
      params: { id },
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
          format: true,
          params: { title: planId(+t.number), file: id },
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
    ...presentation('plan', id),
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
