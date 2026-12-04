import { booleanOf, choiceOf, modelFor, passes } from '../components/BooleanFilter';
import { toSqlFilter } from '../utils/filterModel';

describe('BooleanFilter (Community replacement for the Set filter)', () => {
  it('reads the usual boolean spellings', () => {
    expect([true, 1, 'true', 'TRUE', 'yes', '1'].map(booleanOf)).toEqual([true, true, true, true, true, true]);
    expect([false, 0, 'false', 'no', '0'].map(booleanOf)).toEqual([false, false, false, false, false]);
    expect([null, undefined, '', 'maybe'].map(booleanOf)).toEqual([null, null, null, null]);
  });
  it('round-trips choices through the Set-filter model shape', () => {
    for (const choice of ['all', 'yes', 'no', 'empty'] as const) expect(choiceOf(modelFor(choice))).toBe(choice);
    expect(modelFor('yes')).toEqual({ filterType: 'set', values: ['true'] });
    expect(choiceOf({ filterType: 'set', values: [true as any] })).toBe('yes');
    expect(choiceOf({ filterType: 'set', values: ['true', 'false'] })).toBe('all');
  });
  it('filters rows client-side', () => {
    expect(passes(modelFor('yes'), 'true')).toBe(true);
    expect(passes(modelFor('yes'), false)).toBe(false);
    expect(passes(modelFor('no'), 0)).toBe(true);
    expect(passes(modelFor('empty'), null)).toBe(true);
    expect(passes(null, 'anything')).toBe(true);
  });
  it('keeps server-side filtering: the model translates like the Set filter', () => {
    const sql = toSqlFilter({ ready: modelFor('yes') }, () => 'boolean');
    expect(sql.unresolved).toEqual([]);
    expect(sql.parameter).toEqual(['true']);
    expect(toSqlFilter({ ready: modelFor('empty') }, () => 'boolean').unresolved).toEqual([]);
  });
});
