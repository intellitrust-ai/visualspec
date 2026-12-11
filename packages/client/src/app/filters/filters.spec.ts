import { FAKE_FORMAT } from '../../testing/fake-format';
import { DEFAULT_FILTERS, activeFilters, filterParams, filterTypes } from './filters';

// The filters with a fake format, described only by the test data (ADR-012 D3).

describe('view filters (Requirement 11)', () => {
  it('with the default values it asks nothing: the server already hides citations', () => {
    expect(filterParams(DEFAULT_FILTERS, FAKE_FORMAT)).toEqual({});
    expect(activeFilters(DEFAULT_FILTERS, FAKE_FORMAT)).toBe(0);
  });

  it('the type filter offers the types that are not parts: parts follow their container', () => {
    expect(filterTypes(FAKE_FORMAT)).toEqual(['ricetta', 'dispensa', 'ingrediente']);
    expect(filterTypes(undefined)).toEqual([]);
  });

  it("asks the description's values minus the excluded ones, in the description's order", () => {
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

  it('an excluded value the format does not have does not filter', () => {
    const other = { ...DEFAULT_FILTERS, statuses: ['proposto'], types: ['adr'] };
    expect(filterParams(other, FAKE_FORMAT)).toEqual({});
    // Nor does it count among the active filters (e.g. left over from a project with another format).
    expect(activeFilters(other, FAKE_FORMAT)).toBe(0);
  });

  it('hidden relation types are sent as such: a new type stays visible', () => {
    const hidden = { ...DEFAULT_FILTERS, hiddenTypes: ['usa', 'verifica'] };
    expect(filterParams(hidden, FAKE_FORMAT)).toEqual({ hiddenRelationTypes: 'usa,verifica' });
    expect(filterParams({ ...hidden, citations: true }, FAKE_FORMAT)).toEqual({
      hiddenRelationTypes: 'usa,verifica',
      citations: '1',
    });
  });
});
