import type { RefContext } from './references';
import { attributeBlock, citations, type Heading, type Parsed } from './structure';
import {
  isDateAttr,
  isPriorityAttr,
  isStatusAttr,
  plainValue,
  recognizeDate,
  recognizePriority,
  recognizeStatus,
} from './text';
import type { Attribute, Priority, RawReference, Status, Warning } from './types';

/** Attributi, stato, priorità, data e citazioni di un elemento che inizia con `heading` e finisce a `end`. */
export interface Body {
  attributes: Attribute[];
  references: RawReference[];
  status?: Status;
  priority?: Priority;
  date?: string;
}

export function readBody(
  p: Parsed,
  heading: Heading,
  end: number,
  ctx: RefContext,
  path: string,
  id: string,
  warnings: Warning[],
  options: { priority: boolean; exclude?: [number, number][] } = { priority: false },
): Body {
  const block = attributeBlock(p, heading, ctx);
  const skip = new Set(block.lines);
  for (const [a, b] of options.exclude ?? []) for (let l = a; l < b; l++) skip.add(l);
  const body: Body = {
    attributes: block.attributes,
    references: citations(p, heading.line, end, ctx, skip),
  };
  for (const a of block.attributes) {
    const value = plainValue(a.value);
    const unrecognized = (what: string) =>
      warnings.push({
        kind: 'valore-non-riconosciuto',
        message: `${what} non riconosciuto: "${a.value}"`,
        path,
        line: a.line,
        element: id,
      });
    if (isStatusAttr(a.name)) {
      body.status = recognizeStatus(value);
      if (!body.status) unrecognized('Stato');
    } else if (options.priority && isPriorityAttr(a.name)) {
      body.priority = recognizePriority(value);
      if (!body.priority) unrecognized('Priorità');
    } else if (isDateAttr(a.name)) {
      body.date = recognizeDate(value);
    }
  }
  return body;
}
