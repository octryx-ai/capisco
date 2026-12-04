import { expect, it } from 'vitest';
import { primaryNavigationItems } from '../../../appbuilder/utils/primaryNavigation';
it('configured icons persist while hidden parent routes, arbitrary URLs and other app paths never enter navigation', () => {
  const menu = [
    { id: 1, path: '/tickets', icon: 'FileText', title: 'Tickets' },
    { id: 2, visible: false, children: [{ id: 3, path: '/restricted' }] }
  ];
  expect(
    primaryNavigationItems(
      JSON.stringify([
        { path: '/tickets', label: 'My tickets', icon: 'Briefcase', future: 1 },
        { path: 'https://external' },
        { path: '/restricted' },
        { path: '/other-app' }
      ]),
      menu
    )
  ).toEqual([{ ...menu[0], icon: 'Briefcase', title: 'My tickets', translationKey: null }]);
  expect(primaryNavigationItems('{broken', menu)).toEqual([]);
});
it('carries only configured applied filters, including explicit All and escaped values', () => {
  const menu = [{ id: 1, path: '/tickets', title: 'Tickets' }];
  const items = primaryNavigationItems(JSON.stringify([{ path: '/tickets', filterParams: ['tenant', 'date_from', 'period', 'invalid-key'] }]), menu, {
    tenant: '',
    date_from: '2026-10-05',
    period: '7 & 30',
    secret: 'never',
    'invalid-key': 'never'
  });
  expect(items[0].navigationPath).toBe('/tickets?tenant=&date_from=2026-10-05&period=7+%26+30');
  expect(items[0].path).toBe('/tickets');
  expect(primaryNavigationItems(JSON.stringify([{ path: 'https://external', filterParams: ['tenant'] }]), menu, { tenant: 7 })).toEqual([]);
});
it('keeps all seven permitted pages in order, deduplicates paths and preserves inherited translations', () => {
  const menu = Array.from({ length: 7 }, (_, index) => ({
    id: index,
    path: `/analytics/${index}`,
    title: `Page ${index}`,
    translationKey: `analytics.page.${index}`
  }));
  const value = JSON.stringify([{ path: '/missing' }, ...menu.map(item => ({ path: item.path })), { path: menu[0].path, label: 'duplicate' }]);
  const result = primaryNavigationItems(value, menu);
  expect(result.map(item => item.path)).toEqual(menu.map(item => item.path));
  expect(result[6].translationKey).toBe('analytics.page.6');
});
it('rejects malformed entries and external or hidden menu paths without trusting configuration values', () => {
  const menu = [
    null,
    { path: 'https://external' },
    { path: '//external' },
    { path: '/external', external: true },
    { path: '/bad\\path' },
    { visible: false, children: [{ path: '/hidden' }] },
    { path: '/tickets', title: 'Tickets', icon: 'Folder' }
  ] as any[];
  expect(
    primaryNavigationItems(
      JSON.stringify([
        null,
        [],
        1,
        { path: 'https://external' },
        { path: '//external' },
        { path: '/bad\\path' },
        { path: '/hidden' },
        { path: '/tickets', label: { bad: true }, icon: 4, filterParams: ['tenant', 'tenant'] }
      ]),
      menu,
      { tenant: 0 }
    )
  ).toEqual([{ path: '/tickets', title: 'Tickets', icon: 'Folder', translationKey: null, navigationPath: '/tickets?tenant=0' }]);
  expect(primaryNavigationItems('{}', menu)).toEqual([]);
  expect(primaryNavigationItems('[{"path":"/external"}]', menu)).toEqual([]);
});
