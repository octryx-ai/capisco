import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key)
  })
}));

import { objectApi } from '../objectApi';
import { ObjectFieldsPanel } from '../ObjectFieldsPanel';

const view = {
  type: 'ticket', id: 'T-7', workflow: 'Save ticket',
  fields: [
    { field: { key: 'priority', label: 'Priority', kind: 'CHOICE', required: true, editable: true,
      options: [{ value: 'p1', label: 'Critical' }, { value: 'p2', label: 'High' }] }, value: 'p2', display: 'High' },
    { field: { key: 'asset', label: 'Asset', kind: 'OBJECT', targetType: 'ci', required: false, editable: true }, value: '42', display: 'Mail server' },
    { field: { key: 'budget', label: 'Budget', kind: 'NUMBER', required: false, editable: false }, value: '100' }
  ]
};

const mount = () => render(
  <MemoryRouter>
    <ObjectFieldsPanel api={objectApi('', {})} workspace="desk" type="ticket" id="T-7" />
  </MemoryRouter>
);

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
  http.get.mockImplementation((url: string) => Promise.resolve({ data: url.endsWith('/history')
    ? [{ field: 'priority', label: 'Priority', kind: 'CHOICE', before: 'Normal', after: 'High', by: 'ann', at: '2026-12-07T10:00:00Z' },
       { field: 'vip', label: 'VIP', kind: 'FLAG', before: null, after: 'true', by: 'ann', at: '2026-12-07T09:00:00Z' }]
    : url.endsWith('/search') ? [{ type: { key: 'ci' }, id: '99', title: 'Spare server', properties: [] }] : view }));
});

describe('Object fields panel', () => {
  it('shows values by label and links an object field to its object', async () => {
    mount();
    expect(await screen.findByText('High')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Mail server' });
    expect(link.getAttribute('href')).toBe('/objects/ci/42');
  });

  it('saves only changed fields through the save endpoint and shows refused values next to the field', async () => {
    http.post.mockRejectedValueOnce({ response: { status: 400, data: { success: false, problems: { asset: 'Asset: no object you may see.' } } } });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'p1' } });
    await screen.findByRole('option', { name: 'Spare server' });
    fireEvent.change(screen.getByLabelText('Asset'), { target: { value: '99' } });
    expect(http.get.mock.calls.some((c: any[]) => c[0] === '/api/ontology/runtime/search' && c[1].params.type === 'ci'))
      .toBe(true);
    expect((screen.getByLabelText('Budget') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(http.post).toHaveBeenCalled());
    expect(http.post.mock.calls[0][0]).toBe('/api/ontology/runtime/objects/ticket/T-7/fields');
    expect(http.post.mock.calls[0][1]).toEqual({ values: { priority: 'p1', asset: '99' } });
    expect(await screen.findByText('Asset: no object you may see.')).toBeTruthy();
  });

  it('shows the history of changes on demand', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /History/ }));
    expect(await screen.findByText(/Normal → High/)).toBeTruthy();
    expect(screen.getByText(/– → Yes/)).toBeTruthy();
  });
});
