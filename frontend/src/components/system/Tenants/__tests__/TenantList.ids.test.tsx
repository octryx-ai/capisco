/** Verify that data IDs are shown and duplicate assignments stand out. */
import React from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => ({
    getBackendUrl: () => '',
    getApiHeaders: () => ({}),
  }),
}));

vi.mock('../../../../hooks/useDynamicTranslation', () => ({
  // As in production: if the key is missing from the database, the English
  // default text from the call applies.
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

type Alias = { id: number; tenantId: number; aliasKey: string; propertyValues: Record<string, string> };

/**
 * The list asks for two things: the tenants and the names they are addressed
 * by. Answering both with the same body would be a fiction that hides real
 * breakage, so the double answers per URL.
 */
const show = (tenants: Tenant[], aliases: Alias[] = []) => {
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve(String(url).includes('/api/tenant-aliases') ? aliases : tenants),
    } as Response));
  return render(<TenantList />);
};

/**
 * A tenant's row.
 *
 * Located via the FIRST cell: the same name also appears in the "Parent
 * name appears once per row; the first cell holds it, and the search box could
 * match it too, so the row is found through its first cell.
 */
const rowFrom = async (name: string) => {
  const matches = await screen.findAllByText(name);
  const cell = matches.find(
    (t) => t.closest('tr')?.querySelector('td') === t.closest('td'));
  return cell?.closest('tr') as HTMLElement;
};

/**
 * A row's cells in column order. The parent is not a column of its own: the list is a tree, and a row's place in
 * it says who its parent is.
 */
const DATA_ID = 1;

const idValue = (row: HTMLElement, column: number) =>
  within(row).getAllByRole('cell')[column];

describe('tenant list: the data id', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the data id as a column of its own, and no fixed external id', async () => {
    show([{ id: 1, name: 'Host', parentId: null, externalKey: '0' }]);

    expect(await screen.findByText('Data ID')).toBeTruthy();
    // Any other number of a tenant is a tenant property, not a column here.
    expect(screen.queryByText('External ID')).toBeNull();

    const row = await rowFrom('Host');
    // Read via the COLUMN, not via the text.
    expect(idValue(row, DATA_ID).textContent).toBe('0');
    // name, data id, properties, actions
    expect(within(row).getAllByRole('cell').length).toBe(4);
  });

  it('marks a missing data id as such', async () => {
    show([{ id: 2, name: 'Without data id', parentId: null, externalKey: null }]);

    const row = await rowFrom('Without data id');
    // Labelled rather than empty.
    expect(idValue(row, DATA_ID).textContent).not.toBe('');
    expect(within(row).getAllByTitle(/not set/i).length).toBe(1);
  });

  it('warns when two tenants carry the same id', async () => {
    show([
      { id: 27, name: 'First', parentId: null, externalKey: '28' },
      { id: 30, name: 'Second', parentId: 27, externalKey: '28' },
    ]);

    expect(await screen.findByText(/used by more than one tenant/i)).toBeTruthy();

    // And on BOTH rows, not only on the second - neither of the two is "the
    // right one", both see the other's rows.
    for (const name of ['First', 'Second']) {
      const row = await rowFrom(name);
      const markedCells = within(row).getAllByTitle(/carries the same value/i);
      expect(markedCells.length).toBe(1);
    }
  });

  it('stays quiet as long as every id occurs once', async () => {
    show([
      { id: 1, name: 'Host', parentId: null, externalKey: '0' },
      { id: 2, name: 'Other', parentId: 1, externalKey: '1' },
    ]);

    await waitFor(() => expect(screen.getAllByText('Host').length).toBeGreaterThan(0));
    expect(screen.queryByText(/used by more than one tenant/i)).toBeNull();
  });

  it('does not mistake an empty id for a duplicate', async () => {
    // Two tenants without a data id are not a conflict - "not held" is not an id.
    show([
      { id: 1, name: 'One', parentId: null, externalKey: null },
      { id: 2, name: 'Two', parentId: null, externalKey: null },
    ]);

    await waitFor(() => expect(screen.getByText('One')).toBeTruthy());
    expect(screen.queryByText(/used by more than one tenant/i)).toBeNull();
  });
});

/** A subtree without a data ID receives no rows. An intermediate tenant still covers the data IDs held by its descendants. */
describe('tenant list: ids that are not maintained', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('names the tenant that carries no data id anywhere in its subtree', async () => {
    show([
      { id: 1, name: 'Root', parentId: null, externalKey: '0' },
      { id: 9, name: 'Newly created', parentId: 1, externalKey: null },
    ]);

    expect(await screen.findByText(/no identifier on record/i)).toBeTruthy();

    const row = await rowFrom('Newly created');
    expect(within(row).getByTitle(/users see empty pages/i)).toBeTruthy();
  });

  it('stays quiet for an intermediate node whose child carries an id', async () => {
    // The decisive case. Without this distinction every grouping tenant would
    // be a finding - and the report thereby worthless.
    show([
      { id: 1, name: 'Root', parentId: null, externalKey: '0' },
      { id: 2, name: 'Group node', parentId: 1, externalKey: null },
      { id: 3, name: 'Child with id', parentId: 2, externalKey: '17' },
    ]);

    await waitFor(() => expect(screen.getAllByText('Group node').length).toBeGreaterThan(0));
    expect(screen.queryByText(/no identifier on record/i)).toBeNull();

    const row = await rowFrom('Group node');
    // It stays marked - but as "not held by itself", not as
    // "sees nothing".
    expect(within(row).queryByTitle(/users see empty pages/i)).toBeNull();
    expect(within(row).getAllByTitle(/no rows are attributed/i).length).toBe(1);
  });

  it('stays quiet when every tenant carries a data id', async () => {
    show([
      { id: 1, name: 'Root', parentId: null, externalKey: '0' },
      { id: 2, name: 'Child', parentId: 1, externalKey: '1' },
    ]);

    await waitFor(() => expect(screen.getAllByText('Root').length).toBeGreaterThan(0));
    expect(screen.queryByText(/no identifier on record/i)).toBeNull();
  });

  it('counts the tenants without a data id', async () => {
    show([
      { id: 1, name: 'Data id only', parentId: null, externalKey: '5' },
      { id: 2, name: 'Without id', parentId: null, externalKey: null },
    ]);

    const hint = await screen.findByText(/Data ID: 1/);
    expect(hint.textContent).not.toMatch(/External ID/);
  });

  it('terminates the search even with a cycle in the hierarchy', async () => {
    // The hierarchy is data. An accidental cycle must not bring the display to
    // a halt - the tenant administration would then be unusable because of a
    // typo in the database.
    show([
      { id: 1, name: 'Ring A', parentId: 2, externalKey: null },
      { id: 2, name: 'Ring B', parentId: 1, externalKey: null },
    ]);

    expect(await screen.findByText(/no identifier on record/i)).toBeTruthy();
    expect(screen.getByText(/Data ID: 2/)).toBeTruthy();
  });

  it('does not report the parent just because a child has no id', async () => {
    // The opposite direction to the grouping node: the view goes DOWNWARDS. A
    // root with an id of its own is covered, whatever is missing below it - and
    // the child itself is not.
    show([
      { id: 1, name: 'Root', parentId: null, externalKey: '0' },
      { id: 4, name: 'Child without anything', parentId: 1, externalKey: null },
    ]);

    await screen.findByText(/no identifier on record/i);
    const root = await rowFrom('Root');
    expect(within(root).queryByTitle(/users see empty pages/i)).toBeNull();

    const kind = await rowFrom('Child without anything');
    expect(within(kind).getAllByTitle(/users see empty pages/i).length).toBe(1);
  });
});
