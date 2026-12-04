import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { WidgetEditorDialog } from '../../components/widgeteditor/WidgetEditorDialog';
import { OPEN_STARTERS, rememberAddTarget, setStartAccess } from '../events';

/** "Add tile" offers templates and the import beside the own tile - only to who may edit, never on an existing tile. */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: any) => String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? '')),
    i18n: { language: 'en' }
  })
}));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: () => false }) }));
vi.mock('../../components/chartbuilder/RowsGrid', () => ({ RowsGrid: () => <div /> }));

beforeEach(() =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, status: 404, text: async () => '', json: async () => ({}) }))
  )
);
afterEach(() => {
  cleanup();
  act(() => setStartAccess({ edit: false, admin: false }));
  vi.unstubAllGlobals();
});

const open = (isNew: boolean, onClose = vi.fn()) => {
  render(
    <WidgetEditorDialog
      component={{ id: 'chart-new', type: 'chart', content: '', properties: {} } as any}
      containerId="c1"
      onUpdateComponent={() => {}}
      datasets={[{ id: 45, name: 'Orders' }]}
      onClose={onClose}
      isNew={isNew}
    />
  );
  return onClose;
};

test('a new tile: "Templates" closes the tile editor and opens them at the same place', () => {
  act(() => setStartAccess({ edit: true, admin: false }));
  rememberAddTarget({ containerId: 'c1', afterId: 'w9' });
  const asked = vi.fn();
  document.addEventListener(OPEN_STARTERS, asked);
  const onClose = open(true);
  const tabs = screen.getByRole('tablist', { name: 'How to start' });
  expect(within(tabs).getByRole('tab', { name: 'Own tile' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(within(tabs).getByRole('tab', { name: 'Templates' }));
  expect(onClose).toHaveBeenCalled();
  expect(asked.mock.calls[0][0].detail).toEqual({ tab: 'templates', target: { containerId: 'c1', afterId: 'w9' } });
  document.removeEventListener(OPEN_STARTERS, asked);
});

test('no tabs on an existing tile, and none for who may not edit', () => {
  act(() => setStartAccess({ edit: true, admin: true }));
  open(false);
  expect(screen.queryByRole('tablist', { name: 'How to start' })).toBeNull();
  cleanup();
  act(() => setStartAccess({ edit: false, admin: false }));
  open(true);
  expect(screen.queryByRole('tablist', { name: 'How to start' })).toBeNull();
});
