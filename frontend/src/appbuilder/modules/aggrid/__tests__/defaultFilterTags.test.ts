import { defaultFilterTags } from '../utils/defaultFilterTags';

test('restoring Default keeps the editable relative period and omits empty field templates', () => {
  const range = { type: 'relative', from: { type: 'Last', amount: 7, unit: 'days' }, to: { type: 'Now' } };
  const result = defaultFilterTags([{ column: 'time', required: true }, { column: 'customer' }], [
    { column: 'time', type: 'timestamp', operator: 'between', enabled: true, value: range }
  ], { time: { field: 'time', title: 'Order time' } });
  expect(result).toHaveLength(1); expect(result[0]).toMatchObject({ column: 'time', type: 'timestamp', value: range, filterType: 'inRange', active: true });
  expect(result[0].value).not.toHaveProperty('expression');
});
test('zero bounds, disabled defaults and duplicate columns preserve their actual meanings', () => {
  const tags = defaultFilterTags([{ column: 'amount', value: 5 }], [
    { column: 'amount', operator: 'between', value: 0, valueTo: 10, type: 'number' },
    { column: 'ignored', enabled: false, value: 'x' }, { column: 'empty', value: '' }
  ], {});
  expect(tags).toHaveLength(1); expect(tags[0].value).toEqual({ from: 0, to: 10 });
});
test('explicit legacy expression defaults remain distinct from structured time values', () => {
  const tags = defaultFilterTags([], [{ column: 'time', expression: 'CURRENT_DATE', operator: 'greater_than' }], {});
  expect(tags[0].value).toEqual({ type: 'sql_expression', expression: 'CURRENT_DATE' });
});
