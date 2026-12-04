import { describe, it, expect } from 'vitest';
import { checkStatic, menuLeadsTo } from '../pageCheckStatic';
import { page, rules, grid } from './pageCheckStaticFixtures';

describe('no access to the page', () => {
  const thisPage = { id: 58, name: 'Processing History' };

  it('reports a page with no menu entry and no link', () => {
    const findings = checkStatic(page(grid()), {
      thisPage,
      menuPaths: ['/operations/ticket-list'],
      linkedFrom: []
    });
    const finding = findings.find(f => f.rule === 'noAccess');
    expect(finding).toBeDefined();
    // A detail page that only opens from a link is a correct design - so this
    // is never an error.
    expect(finding!.severity).toBe('hint');
  });

  it('stays silent on a menu entry with a readable address', () => {
    expect(rules(page(grid()), {
      thisPage,
      menuPaths: ['/operations/processing-history'],
      linkedFrom: []
    })).not.toContain('noAccess');
  });

  it('stays silent on a menu entry pointing at the technical address', () => {
    expect(rules(page(grid()), {
      thisPage,
      menuPaths: ['/appbuilder/58/view'],
      linkedFrom: []
    })).not.toContain('noAccess');
  });

  it('stays silent when another page links here', () => {
    expect(rules(page(grid()), {
      thisPage,
      menuPaths: [],
      linkedFrom: [44]
    })).not.toContain('noAccess');
  });

  it('stays silent while menu and links are unknown', () => {
    expect(rules(page(grid()), { thisPage })).not.toContain('noAccess');
  });

  it("does not count a page's link to itself", () => {
    expect(rules(page(grid()), {
      thisPage, menuPaths: [], linkedFrom: [58]
    })).toContain('noAccess');
  });
});

describe('menu check', () => {
  it("compares the last segment of the path with the page's address", () => {
    expect(menuLeadsTo({ id: 69, name: 'Ticket List' }, ['/operations/ticket-list'])).toBe(true);
    expect(menuLeadsTo({ id: 69, name: 'Ticket List' }, ['/operations/ticket-lists'])).toBe(false);
  });

  it('takes the technical name when there is one', () => {
    expect(menuLeadsTo({ id: 70, name: 'Ticket Overview', slug: 'ticket-overview-reg' },
      ['/operations/ticket-overview'])).toBe(false);
    expect(menuLeadsTo({ id: 70, name: 'Ticket Overview', slug: 'ticket-overview-reg' },
      ['/operations/ticket-overview-reg'])).toBe(true);
  });
});
