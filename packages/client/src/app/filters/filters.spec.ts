import { DEFAULT_FILTERS, KIND_OPTIONS, activeFilters, filterParams, toggle } from './filters';

describe('filtri delle viste (Requisito 11)', () => {
  it('con i valori predefiniti non chiede niente: il server nasconde già le citazioni', () => {
    expect(filterParams(DEFAULT_FILTERS)).toEqual({});
    expect(activeFilters(DEFAULT_FILTERS)).toBe(0);
  });

  it("chiede solo i valori scelti, nell'ordine noto", () => {
    const f = {
      ...DEFAULT_FILTERS,
      kinds: ['change', 'requirement'] as const,
      statuses: toggle(DEFAULT_FILTERS.statuses, 'nessuno', false),
      external: false,
    };
    expect(filterParams(f)).toEqual({
      kinds: 'requirement,change',
      statuses: 'proposto,accettato,in corso,implementato,rifiutato,deprecato,superato',
      external: '0',
    });
    expect(activeFilters(f)).toBe(3);
  });

  it('la voce dei requisiti comprende i gruppi (es. le capability di OpenSpec)', () => {
    const kinds = KIND_OPTIONS.requirement.reduce(
      (k, r) => toggle(k, r, false),
      DEFAULT_FILTERS.kinds,
    );
    expect(filterParams({ ...DEFAULT_FILTERS, kinds })).toEqual({
      kinds: 'record,decision,change',
    });
  });

  it('i tipi di relazione nascosti si inviano come tali: un tipo nuovo resta visibile', () => {
    const hidden = { ...DEFAULT_FILTERS, hiddenTypes: ['implements', 'verifica'] };
    expect(filterParams(hidden)).toEqual({ hiddenRelationTypes: 'implements,verifica' });
    expect(filterParams({ ...hidden, citations: true })).toEqual({
      hiddenRelationTypes: 'implements,verifica',
      citations: '1',
    });
  });
});
