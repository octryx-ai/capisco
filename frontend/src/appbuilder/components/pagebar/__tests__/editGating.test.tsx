import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAppBuilderStore } from '../../../store';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => String(o?.defaultValue || k).replace(/\{\{(\w+)\}\}/g, (_: string, x: string) => String(o?.[x] ?? '')),
    i18n: { language: 'en', resolvedLanguage: 'en' }
  })
}));
// stable like the real providers (a new function per render would re-run every effect that depends on it)
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: { username: 'workbench.reader', roles: ['USER'] } }));
const confirm = vi.hoisted(() => async () => true);
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../../context/ConfirmContext', () => ({ useConfirm: () => confirm }));
const layout = JSON.stringify({
  containers: [
    {
      id: 'c',
      type: 'container',
      layout: '',
      layoutType: 'columns',
      columnCount: 12,
      columnFlow: 'rows',
      components: [{ id: 'kpi', type: 'bignumber', content: '', column: 0, columnSpan: 3, columnRow: 0, properties: { queryName: 'q', valueField: 'value' } }]
    }
  ]
});
vi.mock('../../../services/designService', () => ({
  fetchPageLayout: async () => ({ layoutJson: layout, version: 3000 }),
  fetchPageRevisions: async () => [{ id: '3.0', name: 'Version 3.0', timestamp: '2026-11-05T10:00:00', author: 'alice', comment: 'Published from draft 0.2' }],
  savePageLayout: async () => {
    throw new Error('a reader never saves');
  },
  publishPageLayout: async () => {
    throw new Error('a reader never publishes');
  }
}));

import AppBuilder from '../../../AppBuilder';

const rights = vi.hoisted(() => ({ canEdit: false }));
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('/permissions/mine')
        ? { ok: true, json: async () => ({ canView: true, canEdit: rights.canEdit, canPublish: rights.canEdit }) }
        : { ok: true, json: async () => [] }
    )
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  act(() => useAppBuilderStore.getState().setMode('edit'));
});

const open = () =>
  render(
    <MemoryRouter initialEntries={['/appbuilder/262/edit']}>
      <Routes>
        <Route path="/appbuilder/:pageId/edit" element={<AppBuilder />} />
      </Routes>
    </MemoryRouter>
  );

test('who may not edit the page (canEdit false, e.g. a tenant user) gets no switch, no add tile, no save - and the builder stays in view mode', async () => {
  rights.canEdit = false;
  open();
  expect(await screen.findByText('No edit permission for this page.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'View the page' }).getAttribute('href')).toContain('/appbuilder/262/view');
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.queryByRole('button', { name: /Add tile|Save|Publish|More blocks|Versions/ })).toBeNull();
  // even when something asks for edit mode, the builder goes back to view
  act(() => useAppBuilderStore.getState().setMode('edit'));
  await waitFor(() => expect(useAppBuilderStore.getState().mode).toBe('preview'));
});

test('an editor opens the page as it looks, with the "Edit" switch off', async () => {
  rights.canEdit = true;
  open();
  const toggle = await screen.findByRole('switch', { name: /Edit/ });
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  expect(useAppBuilderStore.getState().mode).toBe('preview');
  expect(screen.queryByRole('button', { name: /Add tile/ })).toBeNull();
  act(() => toggle.click());
  expect(useAppBuilderStore.getState().mode).toBe('edit');
  // the bar's "Add tile" and the one at the end of the section
  expect((await screen.findAllByRole('button', { name: /Add tile/ })).length).toBe(2);
});
