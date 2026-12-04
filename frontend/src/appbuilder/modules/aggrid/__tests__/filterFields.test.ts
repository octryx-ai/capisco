import { describe, it, expect } from 'vitest';
import { resolveFilterFields } from '../utils/filterFields';
import { toSqlExpression } from '../utils/timeExpression';
describe('filter eligibility independent of compact grid', () => {
  const columns = ['timestamp', 'amount', 'customerid', 'device', 'ip', 'class', 'carrier', 'adminOnly'];
  const configs = {
    customerid: { hidden: true },
    device: { hidden: true },
    ip: { hidden: true },
    class: { hidden: true },
    carrier: { hidden: true },
    adminOnly: { hidden: true, allowFilter: true, visibleRoles: 'ADMIN' }
  };
  it('retains hidden customer/device/IP/class legacy filters and excludes carriers and unauthorized fields', () => {
    expect(
      resolveFilterFields({
        columns,
        columnConfigs: configs,
        filters: ['customerid', 'device', 'ip', 'class'].map(column => ({ column })),
        roles: ['USER'],
        groups: []
      })
    ).toEqual(['timestamp', 'amount', 'customerid', 'device', 'ip', 'class']);
    expect(columns).toHaveLength(8);
    expect(configs.customerid.hidden).toBe(true);
  });
  it('supports explicit lists and opt-out without adding query fields or role access', () => {
    expect(
      resolveFilterFields({
        columns,
        columnConfigs: { ...configs, ip: { hidden: true, allowFilter: false } },
        filters: [{ column: 'ip' }],
        filterableFields: '["device","ip","adminOnly","notSelected"]',
        roles: ['USER'],
        groups: []
      })
    ).toEqual(['device']);
    expect(resolveFilterFields({ columns, columnConfigs: configs, filterableFields: 'broken', roles: ['ADMIN'], groups: [] })).toEqual([]);
  });
  it('resolves source epoch into Paris JDBC bound literals, fail-closed without source', () => {
    (window as any).appBuilderPageParams = { anchor_timestamp_utc: '1791443520000' };
    expect(toSqlExpression({ type: 'PageTimestamp', offsetDays: 0 })).toBe("'2026-10-08 09:12:00.000'");
    expect(toSqlExpression({ type: 'PageTimestamp', offsetDays: -7 })).toBe("'2026-10-01 09:12:00.000'");
    (window as any).appBuilderPageParams = {};
    expect(toSqlExpression({ type: 'PageTimestamp' })).toBe('NULL');
  });
});
