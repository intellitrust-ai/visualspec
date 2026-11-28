import { FAKE_FORMAT } from '../../testing/fake-format';
import { DEFAULT_FILTERS, activeFilters, filterParams, filterTypes } from './filters';

// I filtri con un formato finto, descritto solo dai dati di prova (ADR-012 D3).

describe('filtri delle viste (Requisito 11)', () => {
  it('con i valori predefiniti non chiede niente: il server nasconde già le citazioni', () => {
    expect(filterParams(DEFAULT_FILTERS, FAKE_FORMAT)).toEqual({});
    expect(activeFilters(DEFAULT_FILTERS, FAKE_FORMAT)).toBe(0);
  });

  it('il filtro per tipo offre i tipi che non sono parti: le parti seguono il loro contenitore', () => {
    expect(filterTypes(FAKE_FORMAT)).toEqual(['ricetta', 'dispensa', 'ingrediente']);
    expect(filterTypes(undefined)).toEqual([]);
  });

  it("chiede i valori della descrizione meno quelli esclusi, nell'ordine della descrizione", () => {
    const f = {
      ...DEFAULT_FILTERS,
      types: ['dispensa'],
      statuses: ['none'],
      values: { difficolta: ['difficile'] },
      external: false,
    };
    expect(filterParams(f, FAKE_FORMAT)).toEqual({
      types: 'ricetta,ingrediente',
      statuses: 'bozza,collaudata,scartata',
      'attribute.difficolta': 'facile,none',
      external: '0',
    });
    expect(activeFilters(f, FAKE_FORMAT)).toBe(4);
  });

  it('un valore escluso che il formato non ha non filtra', () => {
    const other = { ...DEFAULT_FILTERS, statuses: ['proposto'], types: ['adr'] };
    expect(filterParams(other, FAKE_FORMAT)).toEqual({});
    // Nemmeno si conta tra i filtri attivi (es. rimasto da un progetto con un altro formato).
    expect(activeFilters(other, FAKE_FORMAT)).toBe(0);
  });

  it('i tipi di relazione nascosti si inviano come tali: un tipo nuovo resta visibile', () => {
    const hidden = { ...DEFAULT_FILTERS, hiddenTypes: ['usa', 'verifica'] };
    expect(filterParams(hidden, FAKE_FORMAT)).toEqual({ hiddenRelationTypes: 'usa,verifica' });
    expect(filterParams({ ...hidden, citations: true }, FAKE_FORMAT)).toEqual({
      hiddenRelationTypes: 'usa,verifica',
      citations: '1',
    });
  });
});
