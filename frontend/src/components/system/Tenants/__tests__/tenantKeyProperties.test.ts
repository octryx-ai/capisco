import { describe, expect, it } from 'vitest';
import { keyProperties, propertyOptions } from '../tenantKeyProperties';

describe('tenant key properties', () => {
  it('offers only single-valued properties that have a key', () => {
    const list = [
      { id: 1, name: 'Partner number', key: 'partner_id', cardinality: 'one' },
      { id: 2, name: 'Regions', key: 'regions', cardinality: 'many' },
      { id: 3, name: 'Legacy without key', key: null, cardinality: 'one' },
      { id: 4, name: 'Old row', key: 'old_number' },
    ];
    expect(keyProperties(list).map(p => p.key)).toEqual(['partner_id', 'old_number']);
    expect(keyProperties(null)).toEqual([]);
  });

  it('keeps a stored key that is no longer defined, marked as such', () => {
    const defined = [{ name: 'Partner number', key: 'partner_id' }];
    expect(propertyOptions(defined, 'partner_id', 'not defined'))
      .toEqual([{ value: 'partner_id', label: 'Partner number (partner_id)' }]);
    expect(propertyOptions(defined, 'gone_id', 'not defined').map(o => o.label))
      .toEqual(['Partner number (partner_id)', 'gone_id — not defined']);
  });
});
