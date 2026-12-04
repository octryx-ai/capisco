/**
 * The dialog editor must hand back what it was given: opening a dialog and pressing Save must not wipe its fields.
 * The check is about the round trip with an invented dialog, not about a state key name.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

// vi.mock is hoisted above every const, so what the factory needs has to be
// hoisted with it.
const { dialog, put } = vi.hoisted(() => {
  const invented = {
    id: 77,
    name: 'invented-request',
    title: 'Invented',
    purpose: 'REQUEST',
    description: 'An invented dialog',
    fieldsJson: JSON.stringify([
      {
        name: 'action',
        label: 'Type',
        type: 'select',
        default: 'alpha',
        options: [
          { value: 'alpha', label: 'Alpha' },
          { value: 'beta', label: 'Beta' }
        ]
      }
    ])
  };
  return { dialog: invented, put: vi.fn().mockResolvedValue({ data: invented }) };
});

vi.mock('axios', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: [dialog] }),
    put,
    post: vi.fn().mockResolvedValue({ data: dialog }),
    delete: vi.fn().mockResolvedValue({ data: {} })
  }
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? _key
  })
}));

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    getBackendUrl: () => 'http://backend.invalid',
    getApiHeaders: () => ({})
  })
}));

import DialogLibraryPage from '../DialogLibraryPage';

describe('DialogLibraryPage', () => {
  beforeEach(() => put.mockClear());

  it('shows the stored fields when a dialog is opened for editing', async () => {
    render(<DialogLibraryPage />);

    fireEvent.click(await screen.findByTitle('Edit'));

    // The field is there, with its name and its options - not "No fields yet".
    expect(await screen.findByDisplayValue('action')).toBeTruthy();
    expect(screen.getByDisplayValue(/alpha = Alpha/)).toBeTruthy();
    expect(screen.queryByText('No fields yet.')).toBeNull();
  });

  it('saves the fields back instead of wiping them', async () => {
    render(<DialogLibraryPage />);

    fireEvent.click(await screen.findByTitle('Edit'));
    await screen.findByDisplayValue('action');
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => expect(put).toHaveBeenCalled());
    const body = put.mock.calls[0][1] as { fieldsJson: string };
    const saved = JSON.parse(body.fieldsJson);

    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe('action');
    expect(saved[0].options.map((o: { value: string }) => o.value)).toEqual(['alpha', 'beta']);
    expect(saved[0].default).toBe('alpha');
  });
});
