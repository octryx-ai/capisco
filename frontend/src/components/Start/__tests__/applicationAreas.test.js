import { applicationAreas } from '../applicationAreas';

describe('applicationAreas', () => {
  it('lists the reachable entries of all sections in menu order', () => {
    const menu = [
      { id: 1, type: 'section', visible: true, title: 'Catalog', children: [
        { id: 11, type: 'item', visible: true, title: 'Products', path: '/catalog/products' },
        { id: 12, type: 'item', visible: true, title: 'Orders', path: '/catalog/orders' },
      ] },
      { id: 2, type: 'section', visible: true, title: 'Operations', children: [
        { id: 21, type: 'item', visible: true, title: 'Overview', translationKey: 'ops.overview', path: '/ops/overview' },
      ] },
    ];
    expect(applicationAreas(menu).map((a) => a.path)).toEqual(['/catalog/products', '/catalog/orders', '/ops/overview']);
    expect(applicationAreas(menu)[2].translationKey).toBe('ops.overview');
  });

  it('skips hidden, external, start-page and duplicate entries', () => {
    const menu = [
      { id: 1, type: 'section', visible: true, children: [
        { id: 11, visible: false, title: 'Hidden', path: '/a' },
        { id: 12, visible: true, external: true, title: 'Docs', path: 'https://example.org' },
        { id: 13, visible: true, title: 'Home', path: '/' },
        { id: 14, visible: true, title: 'Tickets', path: '/tickets' },
        { id: 15, visible: true, title: 'Tickets again', path: '/tickets' },
      ] },
      { id: 2, type: 'section', visible: false, children: [{ id: 21, visible: true, title: 'X', path: '/x' }] },
    ];
    expect(applicationAreas(menu).map((a) => a.title)).toEqual(['Tickets']);
  });

  it('descends into nested sections and tolerates a missing menu', () => {
    const menu = [{ id: 1, type: 'section', visible: true, children: [
      { id: 11, type: 'section', visible: true, children: [{ id: 111, visible: true, title: 'Deep', path: '/deep' }] },
    ] }];
    expect(applicationAreas(menu).map((a) => a.path)).toEqual(['/deep']);
    expect(applicationAreas(undefined)).toEqual([]);
  });
});
