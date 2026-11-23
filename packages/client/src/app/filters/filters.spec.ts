import { DEFAULT_FILTERS, activeFilters, filterParams, toggle } from './filters';

describe('filtri delle viste (Requisito 11)', () => {
  it('con i valori predefiniti non chiede niente: il server nasconde già le citazioni', () => {
    expect(filterParams(DEFAULT_FILTERS)).toEqual({});
    expect(activeFilters(DEFAULT_FILTERS)).toBe(0);
  });

  it("chiede solo i valori scelti, nell'ordine noto", () => {
    const f = {
      ...DEFAULT_FILTERS,
      kinds: ['cambiamento', 'requisito'] as const,
      statuses: toggle(DEFAULT_FILTERS.statuses, 'nessuno', false),
      external: false,
    };
    expect(filterParams(f)).toEqual({
      kinds: 'requisito,cambiamento',
      statuses: 'proposto,accettato,in corso,implementato,rifiutato,deprecato,superato',
      external: '0',
    });
    expect(activeFilters(f)).toBe(3);
  });

  it('i tipi di relazione nascosti si inviano come tali: un tipo nuovo resta visibile', () => {
    const hidden = { ...DEFAULT_FILTERS, hiddenTypes: ['realizza', 'verifica'] };
    expect(filterParams(hidden)).toEqual({ hiddenRelationTypes: 'realizza,verifica' });
    expect(filterParams({ ...hidden, citations: true })).toEqual({
      hiddenRelationTypes: 'realizza,verifica',
      citations: '1',
    });
  });
});
