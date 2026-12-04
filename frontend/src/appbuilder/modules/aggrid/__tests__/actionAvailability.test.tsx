import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { ActionBarSection } from '../properties/sections/ActionBarSection';
import { ActionBar } from '../components/ActionBar';

const fixture = vi.hoisted(() => ({ saved: vi.fn(), action: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: any) => (key === 'workbench.pending' ? 'Write contract pending' : o?.defaultValue || key),
    i18n: { language: 'en' }
  })
}));
vi.mock('../../../utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test('the Builder can register a disabled action with a reason and no invented workflow; the rendered action cannot execute', async () => {
  const fetch = vi.fn(async () => ({ ok: true, json: async () => [] }));
  vi.stubGlobal('fetch', fetch);
  function Editor() {
    const [component, setComponent] = useState<any>({ id: 'grid', properties: { showActionBar: 'true', actionButtons: '[]' } });
    return (
      <>
        <ActionBarSection
          component={component}
          containerId="canvas"
          onUpdateComponent={(_id, _parent, update) => {
            fixture.saved(update);
            setComponent({ ...component, ...update });
          }}
        />
        <ActionBar actionButtons={JSON.parse(component.properties.actionButtons)} selectedRows={[{ eventid: 1 }]} onActionClick={fixture.action} />
      </>
    );
  }
  render(<Editor />);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  fireEvent.change(screen.getByPlaceholderText('e.g. Approve, Reject, ...'), { target: { value: 'Assign ticket' } });
  expect(screen.getByRole('button', { name: 'Add a button' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Keep action disabled' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Reason shown to the user' }), { target: { value: 't:workbench.pending' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add a button' }));
  const stored = JSON.parse(fixture.saved.mock.calls.at(-1)![0].properties.actionButtons)[0];
  expect(stored).toMatchObject({ label: 'Assign ticket', workflow: '', disabled: true, disabledReason: 't:workbench.pending' });
  const action = screen.getByRole('button', { name: 'Assign ticket' });
  expect(action).toBeDisabled();
  expect(action).toHaveAttribute('title', 'Write contract pending');
  fireEvent.click(action);
  expect(fixture.action).not.toHaveBeenCalled();
  expect(fetch.mock.calls.every(([url]) => url === '/api/appbuilder/dialogs')).toBe(true);
});
