import { describe, expect, it } from 'vitest';
import { viewOptions } from '../src/http/options';

const parse = (query: string) => viewOptions(new URLSearchParams(query));

describe('view options', () => {
  it('reads the types excluded from the overview, as identifiers of the format', () => {
    expect(parse('without=adr,plan')).toEqual({ without: ['adr', 'plan'] });
    expect(parse('without=')).toEqual({ without: [] });
  });

  it('reads the filters by type, status and attribute', () => {
    expect(parse('types=requirement&statuses=accepted,none')).toEqual({
      types: ['requirement'],
      statuses: ['accepted', 'none'],
    });
    expect(parse('attribute.priority=high,none&attribute.rischio=')).toEqual({
      attributes: { priority: ['high', 'none'], rischio: [] },
    });
  });

  it('reads the shown and hidden relation types', () => {
    expect(parse('relationTypes=related,implements')).toEqual({
      relationTypes: ['related', 'implements'],
    });
    expect(parse('hiddenRelationTypes=implements')).toEqual({
      hiddenRelationTypes: ['implements'],
    });
  });

  it('ignores unrecognised values', () => {
    expect(parse('decisions=forse')).toEqual({});
  });
});
