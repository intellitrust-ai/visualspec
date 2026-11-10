import { describe, expect, it } from 'vitest';
import { viewOptions } from '../src/http/options';

const parse = (query: string) => viewOptions(new URLSearchParams(query));

describe('opzioni della vista', () => {
  it('accetta decisions come sinonimo di adrs', () => {
    expect(parse('decisions=0')).toEqual({ adrs: false });
    expect(parse('adrs=0')).toEqual({ adrs: false });
    expect(parse('decisions=1&requirements=0')).toEqual({ adrs: true, requirements: false });
  });

  it('se compaiono entrambi vale adrs', () => {
    expect(parse('adrs=1&decisions=0')).toEqual({ adrs: true });
  });

  it('ignora i valori non riconosciuti', () => {
    expect(parse('decisions=forse')).toEqual({});
  });
});
