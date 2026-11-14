import { DEFAULT_FILTERS, activeFilters, filterParams, toggle } from './filters';

describe('filtri delle viste (Requisito 11)', () => {
  const types = ['correlato', 'realizza', 'verifica'];

  it('con i valori predefiniti non chiede niente: il server nasconde già le citazioni', () => {
    expect(filterParams(DEFAULT_FILTERS, types)).toEqual({});
    expect(activeFilters(DEFAULT_FILTERS)).toBe(0);
  });

  it("chiede solo i valori scelti, nell'ordine noto", () => {
    const f = {
      ...DEFAULT_FILTERS,
      kinds: ['plan', 'requirement'] as const,
      statuses: toggle(DEFAULT_FILTERS.statuses, 'nessuno', false),
      external: false,
    };
    expect(filterParams(f, types)).toEqual({
      kinds: 'requirement,plan',
      statuses: 'proposto,accettato,in corso,implementato,rifiutato,deprecato,superato',
      external: '0',
    });
    expect(activeFilters(f)).toBe(3);
  });

  it("i tipi di relazione nascosti diventano l'elenco di quelli mostrati, con le citazioni se richieste", () => {
    const hidden = { ...DEFAULT_FILTERS, hiddenTypes: ['realizza'] };
    expect(filterParams(hidden, types)).toEqual({ relationTypes: 'correlato,verifica' });
    expect(filterParams({ ...hidden, citations: true }, types)).toEqual({
      relationTypes: 'correlato,verifica,citazione',
      citations: '1',
    });
    expect(filterParams({ ...DEFAULT_FILTERS, hiddenTypes: types }, types)).toEqual({
      relationTypes: '',
    });
  });
});
