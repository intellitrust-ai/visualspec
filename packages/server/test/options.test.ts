import { describe, expect, it } from 'vitest';
import { viewOptions } from '../src/http/options';

const parse = (query: string) => viewOptions(new URLSearchParams(query));

describe('opzioni della vista', () => {
  it("legge i ruoli esclusi dalla vista d'insieme, ignorando quelli sconosciuti", () => {
    expect(parse('without=registro,cambiamento,altro')).toEqual({
      without: ['registro', 'cambiamento'],
    });
    expect(parse('without=')).toEqual({ without: [] });
  });

  it('legge i tipi di relazione mostrati e quelli nascosti', () => {
    expect(parse('relationTypes=correlato,realizza')).toEqual({
      relationTypes: ['correlato', 'realizza'],
    });
    expect(parse('hiddenRelationTypes=realizza')).toEqual({ hiddenRelationTypes: ['realizza'] });
  });

  it('ignora i valori non riconosciuti', () => {
    expect(parse('decisions=forse')).toEqual({});
  });
});
