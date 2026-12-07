import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key) })
}));

import { TypeFieldsEditor } from '../TypeFieldsEditor';
import type { ObjectType } from '../ontologyTypes';

const ticket: ObjectType = {
  key: 'ticket', name: 'Ticket', plural: 'Tickets', icon: 'box', keyColumn: 'id', titleColumn: 'subject', properties: [],
  status: 'ACCEPTED', fields: [{ key: 'asset', label: 'Asset', kind: 'OBJECT', targetType: 'ci' }], fieldsWorkflow: null
};
const ci: ObjectType = { ...ticket, key: 'ci', name: 'Configuration item', fields: [] };
const api = { workflows: vi.fn().mockResolvedValue([{ id: 1, name: 'Save ticket' }]) } as any;

describe('Record fields editor', () => {
  it('adds a field, retires instead of deleting and picks the save workflow', async () => {
    const onChange = vi.fn();
    render(<TypeFieldsEditor api={api} workspace="desk" type={ticket} types={[ticket, ci]} taxonomies={[]} onChange={onChange} />);
    expect(screen.getByText('asset')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Add field/ }));
    expect(onChange.mock.calls[0][0][1]).toEqual({ label: 'New field', kind: 'TEXT' });
    fireEvent.click(screen.getByRole('button', { name: 'Retire field' }));
    expect(onChange.mock.calls[1][0][0].retired).toBe(true);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Save ticket' })).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Saved by workflow'), { target: { value: 'Save ticket' } });
    expect(onChange.mock.calls[2][1]).toBe('Save ticket');
  });
});
