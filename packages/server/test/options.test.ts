import { describe, expect, it } from 'vitest';
import { viewOptions } from '../src/http/options';

const parse = (query: string) => viewOptions(new URLSearchParams(query));

describe('opzioni della vista', () => {
  it("legge i tipi esclusi dalla vista d'insieme, come identificatori del formato", () => {
    expect(parse('without=adr,plan')).toEqual({ without: ['adr', 'plan'] });
    expect(parse('without=')).toEqual({ without: [] });
  });

  it('legge i filtri per tipo, per stato e per attributo', () => {
    expect(parse('types=requirement&statuses=accepted,none')).toEqual({
      types: ['requirement'],
      statuses: ['accepted', 'none'],
    });
    expect(parse('attribute.priority=high,none&attribute.rischio=')).toEqual({
      attributes: { priority: ['high', 'none'], rischio: [] },
    });
  });

  it('legge i tipi di relazione mostrati e quelli nascosti', () => {
    expect(parse('relationTypes=related,implements')).toEqual({
      relationTypes: ['related', 'implements'],
    });
    expect(parse('hiddenRelationTypes=implements')).toEqual({
      hiddenRelationTypes: ['implements'],
    });
  });

  it('ignora i valori non riconosciuti', () => {
    expect(parse('decisions=forse')).toEqual({});
  });
});
