/** Verify that tenants preserve their parent-child relationships and remain reachable in the tree. */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => ({
    getBackendUrl: () => '',
    getApiHeaders: () => ({}),
  }),
}));

vi.mock('../../../../hooks/useDynamicTranslation', () => ({
  default: () => ({ translate: (_k: string, fallback?: string) => fallback ?? _k }),
}));

vi.mock('react-toastify', () => ({
  toast: { success: () => undefined, error: () => undefined },
}));

import TenantList from '../TenantList';

type Tenant = {
  id: number;
  name: string;
  parentId: number | null;
  externalKey: string | null;
};

/* Host -> Fabrikam -> FAB_DK, and a second reference beside it. */
const TREE: Tenant[] = [
  { id: 1, name: 'Host', parentId: null, externalKey: '0' },
  { id: 48, name: 'Fabrikam', parentId: 1, externalKey: '94' },
  { id: 120, name: 'Fabrikam (FAB_DK)', parentId: 48, externalKey: '122' },
  { id: 14, name: 'Adatum', parentId: 1, externalKey: '93' },
];

type Alias = { id: number; tenantId: number; aliasKey: string; propertyValues: Record<string, string> };

/**
 * The list asks for two things: the tenants and the names they are addressed
 * by. Answering both with the same body would be a fiction that hides real
 * breakage, so the double answers per URL.
 */
const show = (tenants: Tenant[], aliases: Alias[] = [], aliasDelayMs = 0) => {
  vi.stubGlobal('fetch', (url: string) => {
    const isAlias = String(url).includes('/api/tenant-aliases');
    const answer = { ok: true, json: () => Promise.resolve(isAlias ? aliases : tenants) } as Response;
    return isAlias && aliasDelayMs ? new Promise(resolve => setTimeout(() => resolve(answer), aliasDelayMs)) : Promise.resolve(answer);
  });
  return render(<TenantList />);
};

/**
 * Waits until the list has finished loading: the refresh button is usable again and the tree is drawn. Reading the
 * rows as soon as the first name shows up raced the rest of the load.
 */
const loaded = async () => {
  await waitFor(() => {
    expect(screen.getByTitle('Refresh List')).toBeEnabled();
    expect(screen.getByText('Host')).toBeInTheDocument();
  });
};

/** The names in the order the table lists them. */
const names = () => screen.getAllByRole('row').slice(1)
  .map(row => within(row).getAllByRole('cell')[0].textContent?.trim() ?? '');

const rowOf = (name: string) => screen.getAllByRole('row')
  .find(row => within(row).queryAllByRole('cell')[0]?.textContent?.includes(name)) as HTMLElement;

const expandButton = (name: string) =>
  within(rowOf(name)).getByTitle(/Expand|Collapse/);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the tenant tree', () => {

  it('lists a child under its parent, not somewhere by name', async () => {
    show(TREE);
    await loaded();

    fireEvent.click(expandButton('Fabrikam'));
    await screen.findByText('Fabrikam (FAB_DK)');

    const order = names();
    expect(order[0]).toContain('Host');
    // Adatum sorts before Fabrikam, and a flat alphabetical table would
    // therefore put FAB_DK next to neither of them.
    expect(order.findIndex(n => n.includes('Fabrikam (FAB_DK)')))
      .toBe(order.findIndex(n => n.includes('Fabrikam') && !n.includes('FAB_DK')) + 1);
  });

  it('indents each level, so depth is visible and not merely stated', async () => {
    show(TREE);
    await loaded();
    fireEvent.click(expandButton('Fabrikam'));
    await screen.findByText('Fabrikam (FAB_DK)');

    const indent = (name: string) => {
      const box = within(rowOf(name)).getAllByRole('cell')[0].firstElementChild as HTMLElement;
      return parseFloat(box.style.paddingLeft || '0');
    };
    expect(indent('Host')).toBe(0);
    expect(indent('Adatum')).toBeGreaterThan(indent('Host'));
    expect(indent('Fabrikam (FAB_DK)')).toBeGreaterThan(indent('Adatum'));
  });

  it('hides a subtree when collapsed, and says how many it hides', async () => {
    show(TREE);
    await loaded();

    expect(screen.queryByText('Fabrikam (FAB_DK)')).toBeNull();
    expect(rowOf('Fabrikam').textContent).toContain('1 below');

    fireEvent.click(expandButton('Fabrikam'));
    await screen.findByText('Fabrikam (FAB_DK)');
    expect(screen.getByText('Fabrikam (FAB_DK)')).toBeTruthy();
  });

  /* A match three levels down is useless if its parents are collapsed. */
  it('a search shows what matches together with the tenants above it', async () => {
    show(TREE);
    await loaded();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'FAB_DK' } });

    const order = names();
    expect(order.some(n => n.includes('Fabrikam (FAB_DK)'))).toBe(true);
    expect(order.some(n => n.includes('Host'))).toBe(true);
    expect(order.some(n => n.includes('Adatum'))).toBe(false);
  });

  it('finds a tenant by its identifier as well as by its name', async () => {
    show(TREE);
    await loaded();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '94' } });

    expect(names().some(n => n.includes('Fabrikam'))).toBe(true);
  });

  /* Losing a tenant from the administration is worse than showing it oddly. */
  it('still shows a tenant whose parent is gone, and marks it', async () => {
    show([...TREE, {
      id: 200, name: 'Orphan Ltd', parentId: 999, externalKey: '140',
    }]);
    await loaded();

    expect(rowOf('Orphan Ltd').textContent).toContain('parent missing');
  });

  /*
   * The distinction the whole alias concept exists for: FAB_DK is not a
   * customer of its own, it is a name Fabrikam answers to. Eleven of them
   * were created as tenants because the list offered nothing else, and each
   * showed up as a tenant whose main identifiers were all missing.
   */
  it('shows an alias under its tenant, marked as one and not as a tenant', async () => {
    show(TREE, [
      { id: 7, tenantId: 48, aliasKey: 'FAB_DK', propertyValues: { '4': '208' } },
      { id: 8, tenantId: 48, aliasKey: 'DAK', propertyValues: {} },
    ]);
    await loaded();

    fireEvent.click(expandButton('Fabrikam'));
    await screen.findByText('Fabrikam (FAB_DK)');

    const order = names();
    // Alphabetical among themselves, directly below their tenant, before the
    // sub-tenants.
    expect(order.filter(n => n.includes('Alias')).length).toBe(2);
    expect(order[order.findIndex(n => n === 'Fabrikam') + 1]).toContain('DAK');
    expect(rowOf('FAB_DK').textContent).toContain('Uses the identifiers of Fabrikam');
    expect(rowOf('FAB_DK').textContent).not.toContain('not set');
  });

  it('a search finds a tenant by a name it is addressed by', async () => {
    show(TREE, [{ id: 7, tenantId: 48, aliasKey: 'DAK_SE', propertyValues: {} }]);
    await loaded();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'DAK_SE' } });

    expect(names().some(n => n === 'Fabrikam')).toBe(true);
    expect(names().some(n => n.includes('Adatum'))).toBe(false);
  });

  /* The aliases used to arrive in a second request after the tenants were drawn, with the root still collapsed. */
  it('draws the tree only complete: roots open and aliases there, even when the aliases answer later', async () => {
    show(TREE, [{ id: 7, tenantId: 48, aliasKey: 'DAK_SE', propertyValues: {} }], 30);
    await screen.findByText('Host');

    expect(rowOf('Fabrikam')).toBeTruthy();
    expect(rowOf('Adatum')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'DAK_SE' } });
    expect(names()).toContain('Fabrikam');
  });

  it('expand all and collapse all reach every level', async () => {
    show(TREE);
    await loaded();

    fireEvent.click(screen.getByText('Expand all'));
    await waitFor(() => expect(screen.getByText('Fabrikam (FAB_DK)')).toBeTruthy());

    fireEvent.click(screen.getByText('Collapse all'));
    await waitFor(() => expect(screen.queryByText('Adatum')).toBeNull());
    expect(screen.getByText('Host')).toBeTruthy();
  });
});
