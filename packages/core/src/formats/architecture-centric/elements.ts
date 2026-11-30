import { attributeBlock, citations } from '../../kit/attributes';
import type { Heading, Parsed } from '../../kit/parse';
import { plainValue } from '../../kit/text';
import { scannerOf, type RefContext } from './references';
import {
  isDateAttr,
  isPriorityAttr,
  isStatusAttr,
  recognizeDate,
  recognizePriority,
  recognizeStatus,
} from './text';
import type { Attribute, RawReference, Warning } from '../../model/types';

/** Attributi, stato, priorità, data e citazioni di un elemento che inizia con `heading` e finisce a `end`. */
export interface Body {
  attributes: Attribute[];
  references: RawReference[];
  /** Uno stato della descrizione del formato (`describe.ts`). */
  status?: string;
  /** Una priorità della descrizione del formato. */
  priority?: string;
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
  const scan = scannerOf(ctx);
  const block = attributeBlock(p, heading, scan);
  const skip = new Set(block.lines);
  for (const [a, b] of options.exclude ?? []) for (let l = a; l < b; l++) skip.add(l);
  const body: Body = {
    attributes: block.attributes,
    references: citations(p, heading.line, end, scan, skip),
  };
  for (const a of block.attributes) {
    const value = plainValue(a.value);
    const unrecognized = (attribute: 'status' | 'priority') =>
      warnings.push({
        kind: 'valore-non-riconosciuto',
        format: true,
        params: { attribute, value: a.value },
        path,
        line: a.line,
        element: id,
      });
    if (isStatusAttr(a.name)) {
      body.status = recognizeStatus(value);
      if (!body.status) unrecognized('status');
    } else if (options.priority && isPriorityAttr(a.name)) {
      body.priority = recognizePriority(value);
      if (!body.priority) unrecognized('priority');
    } else if (isDateAttr(a.name)) {
      body.date = recognizeDate(value);
    }
  }
  return body;
}
