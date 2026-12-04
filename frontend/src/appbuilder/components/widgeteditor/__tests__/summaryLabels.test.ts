/**
 * Generated pages name their filters with "t:<key>" texts; the tile editor's plain-language line must show the text,
 * never the key (not "depends on t:monitor.filter.tenant").
 */
import { plainText, sqlSummary } from '../model/summary';

const t = (key: string, o?: any) => {
  const own: Record<string, string> = { 'monitor.filter.tenant': 'Tenant' };
  if (key in own) return own[key];
  return String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? ''));
};

test('a t: filter label is shown translated in the summary', () => {
  const parts = sqlSummary(t, { columns: ['n'], filters: ['filter.tenant'] },
    { pageFilters: [{ name: 'tenant', label: 't:monitor.filter.tenant' }], loading: { loadWhen: 'onOpen' } } as any);
  const text = parts.map(p => plainText(p.segments.map(s => s.text).join(''))).join(' · ');
  expect(text).toContain('depends on Tenant');
  expect(text).not.toContain('t:monitor');
});
