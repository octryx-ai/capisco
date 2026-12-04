/**
 * The role section in the real editor: the author sees the roles as pills,
 * picks from the role administration (technical accounts left out), and what
 * reaches the server is the plain div with the chosen list.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'en' }, t: (k: string, o?: any) => String(o?.defaultValue ?? k) }),
}));
vi.mock('../../../../appbuilder/utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));

import RichTextEditor from '../editor/RichTextEditor';

beforeEach(() => {
  // The popover places itself with ResizeObserver, which jsdom does not have.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve([
      { roleName: 'ADMIN' }, { roleName: 'DATA_EDITOR' }, { roleName: 'REPORT_ADMIN' },
      { roleName: 'SERVICE_RUNTIME', technical: true },
    ]),
  })));
});
afterEach(() => vi.unstubAllGlobals());

it('shows the roles as pills and stores the picked list on the div', async () => {
  const onChange = vi.fn();
  render(<RichTextEditor value='<div data-roles="ADMIN"><h2>Ops</h2><p>Rotate the key.</p></div>' docKey="en" onChange={onChange} />);

  expect(await screen.findByText('Visible to roles', { selector: '.apb-rolesection__label' })).toBeTruthy();
  expect(screen.getByText('ADMIN', { selector: '.apb-rolesection__pill' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Change roles' }));
  const editor = await screen.findByRole('checkbox', { name: 'DATA_EDITOR' });
  expect(screen.queryByRole('checkbox', { name: 'SERVICE_RUNTIME' })).toBeNull();
  expect((screen.getByRole('checkbox', { name: 'ADMIN' }) as HTMLInputElement).disabled).toBe(true);

  fireEvent.click(editor);
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  const last = onChange.mock.calls.at(-1)![0];
  expect(last.html).toContain('<div data-roles="ADMIN,DATA_EDITOR"><h2>Ops</h2><p>Rotate the key.</p></div>');
  expect(screen.getByText('DATA_EDITOR', { selector: '.apb-rolesection__pill' })).toBeTruthy();
});
