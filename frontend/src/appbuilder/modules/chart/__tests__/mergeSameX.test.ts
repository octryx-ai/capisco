/**
 * Tenant-scoped queries keep one row per tenant: the chart sums rows with the same x (mergeSameX) and a KPI tile shares
 * over the summed rows (agg 'ratio'), never over another tenant's rows, which the query does not return.
 */
import { mergeSameX } from '../longFormat';
import { aggregate } from '../../../utils/aggregate';

test('rows with the same day are one point with summed values', () => {
  const rows = [{ day: '2026-10-28', returns: 94, tenant_id: 57 }, { day: '2026-10-28', returns: 111, tenant_id: 24 },
                { day: '2026-10-29', returns: 2, tenant_id: 57 }];
  expect(mergeSameX(rows, 'day', ['returns'])).toEqual([{ day: '2026-10-28', returns: 205, tenant_id: 57 },
                                                         { day: '2026-10-29', returns: 2, tenant_id: 57 }]);
});

test('ratio divides the sums, not the average of the rows\' shares', () => {
  const rows = [{ returns: 140, orders: 283 }, { returns: 96, orders: 274 }];
  expect(aggregate(rows, 'returns', 'ratio', 'orders')).toBeCloseTo(236 / 557, 6);
  expect(aggregate([{ returns: 1, orders: 0 }], 'returns', 'ratio', 'orders')).toBeNull();
});
