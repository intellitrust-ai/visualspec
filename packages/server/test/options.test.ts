import { describe, expect, it } from 'vitest';
import { viewOptions } from '../src/http/options';

const parse = (query: string) => viewOptions(new URLSearchParams(query));

describe('opzioni della vista', () => {
  it("legge i ruoli esclusi dalla vista d'insieme, ignorando quelli sconosciuti", () => {
    expect(parse('without=record,change,altro')).toEqual({
      without: ['record', 'change'],
    });
    expect(parse('without=')).toEqual({ without: [] });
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
