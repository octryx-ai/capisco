import { describe, it, expect } from 'vitest';
import { countStatuses, percent, provenanceLine, relationLabel } from '../ontologyDraft';

describe('ontologyDraft', () => {
  it('counts statuses and formats scores', () => {
    expect(countStatuses([{ status: 'SUGGESTED' }, { status: 'ACCEPTED' }, { status: 'SUGGESTED' }])).toEqual({ SUGGESTED: 2, ACCEPTED: 1, REJECTED: 0 });
    expect(percent(0.956)).toBe('96 %');
    expect(percent(null)).toBe('');
  });

  it('reads provenance and relations as one line', () => {
    expect(provenanceLine({ signals: ['name-pattern', 'value-overlap'], score: 0.98, matchRate: 0.96, confirmedBy: 'admin', confirmedAt: '2026-12-06T10:00:00Z' }))
      .toBe('name-pattern, value-overlap · overlap 96 % · admin · 2026-12-06');
    const model = { objectTypes: [{ key: 'order', name: 'Order' }, { key: 'customer', name: 'Customer' }], relations: [], timeEvents: [] } as any;
    expect(relationLabel(model, { sourceType: 'order', targetType: 'customer' } as any)).toBe('Order → Customer');
  });
});
