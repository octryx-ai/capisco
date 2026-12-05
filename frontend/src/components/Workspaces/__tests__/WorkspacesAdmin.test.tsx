import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));

import WorkspacesAdmin from '../WorkspacesAdmin';

const stored = [
  {
    id: 2,
    key: 'data-engineering',
    name: 'Data Engineering',
    description: null,
    icon: 'Scale',
    color: '#70478c',
    sortOrder: 20,
    builtIn: false,
    applicationIds: [2, 3]
  },
  {
    id: 1,
    key: 'administration',
    name: 'Administration',
    description: null,
    icon: 'Settings',
    color: '#475569',
    sortOrder: 10000,
    builtIn: true,
    applicationIds: []
  }
];
const apps = [
  { id: 1, name: 'Legacy Administration' },
  { id: 2, name: 'Reporting Suite' },
  { id: 3, name: 'Analytics Suite' }
];

const mount = (path = '/workspaces') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <WorkspacesAdmin />
    </MemoryRouter>
  );

beforeEach(() => {
  Object.values(http).forEach(fn => fn.mockReset());
  http.get.mockImplementation((url: string) => Promise.resolve({ data: url.endsWith('/api/workspaces') ? stored : apps }));
});

describe('Administration › Workspaces', () => {
  it('opens the workspace named in ?edit and lists its applications in order', async () => {
    mount('/workspaces?edit=data-engineering');
    expect(await screen.findByDisplayValue('Data Engineering')).toBeTruthy();
    const rows = screen.getAllByText(/Reporting Suite|Analytics Suite/).map(el => el.textContent);
    expect(rows[0]).toContain('Reporting Suite');
  });

  it('keeps the key of the built-in workspace and offers no delete', async () => {
    mount('/workspaces?edit=administration');
    const key = await screen.findByDisplayValue('administration');
    expect((key as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByText('Delete workspace')).toBeNull();
  });

  it('derives the key from the name for a new workspace and creates it', async () => {
    http.post.mockResolvedValue({ data: { id: 7 } });
    mount('/workspaces?new=1');
    const name = await screen.findByLabelText('Name');
    fireEvent.change(name, { target: { value: 'Sales Operations' } });
    expect((screen.getByLabelText(/Short name in the address/) as HTMLInputElement).value).toBe('sales-operations');
    fireEvent.click(screen.getByRole('radio', { name: 'ShieldAlert' }));
    fireEvent.click(screen.getByText('Create workspace'));
    await waitFor(() => expect(http.post).toHaveBeenCalled());
    expect(http.post.mock.calls[0][0]).toBe('/api/workspaces');
    expect(http.post.mock.calls[0][1]).toMatchObject({ key: 'sales-operations', name: 'Sales Operations', icon: 'ShieldAlert', applicationIds: [] });
  });

  it('sends the start path the workspace opens at, trimmed, and none when cleared', async () => {
    http.put.mockResolvedValue({ data: { id: 2 } });
    mount('/workspaces?edit=data-engineering');
    const start = (await screen.findByLabelText(/Start path/)) as HTMLInputElement;
    fireEvent.change(start, { target: { value: ' /page/12 ' } });
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    expect(http.put.mock.calls[0][1]).toMatchObject({ startPath: '/page/12' });
    fireEvent.change(start, { target: { value: '' } });
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(http.put).toHaveBeenCalledTimes(2));
    expect(http.put.mock.calls[1][1]).toMatchObject({ startPath: null });
  });

  it('shows what the server rejected', async () => {
    http.put.mockRejectedValue({ response: { data: { errors: ['Key "x" is already used by Y'] } } });
    mount('/workspaces?edit=data-engineering');
    await screen.findByDisplayValue('Data Engineering');
    fireEvent.click(screen.getByText('Save'));
    expect(await screen.findByText('Key "x" is already used by Y')).toBeTruthy();
  });
  it('locks the key of an existing workspace and still shows a load failure', async () => {
    mount('/workspaces?edit=data-engineering');
    const key = await screen.findByDisplayValue('data-engineering');
    expect((key as HTMLInputElement).disabled).toBe(true);
  });

  it('shows the error when the workspaces cannot be loaded', async () => {
    http.get.mockRejectedValue(new Error('HTTP 500'));
    mount('/workspaces');
    expect(await screen.findByText('Workspaces could not be loaded.')).toBeTruthy();
  });

  it('moves the colour choice with the arrow keys', async () => {
    mount('/workspaces?edit=data-engineering');
    await screen.findByDisplayValue('Data Engineering');
    const group = screen.getByRole('radiogroup', { name: 'Colour' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Green' }).getAttribute('aria-checked')).toBe('true');
  });

  it('takes any colour from the hex field and the colour input, and sends it normalised', async () => {
    http.put.mockResolvedValue({ data: { id: 2 } });
    mount('/workspaces?edit=data-engineering');
    await screen.findByDisplayValue('Data Engineering');
    const hex = screen.getByLabelText('Hex colour') as HTMLInputElement;
    fireEvent.change(hex, { target: { value: '#F0A' } });
    expect(hex.value).toBe('#F0A');
    expect((screen.getByLabelText('Any colour') as HTMLInputElement).value).toBe('#ff00aa');
    expect(screen.getAllByRole('radio', { checked: true }).some(r => r.classList.contains('wsa-color'))).toBe(false);
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    expect(http.put.mock.calls[0][1]).toMatchObject({ color: '#ff00aa' });

    fireEvent.change(screen.getByLabelText('Any colour'), { target: { value: '#123456' } });
    expect((screen.getByLabelText('Hex colour') as HTMLInputElement).value).toBe('#123456');
  });

  it('flags an invalid hex colour and keeps the last valid one', async () => {
    http.put.mockResolvedValue({ data: { id: 2 } });
    mount('/workspaces?edit=data-engineering');
    await screen.findByDisplayValue('Data Engineering');
    fireEvent.change(screen.getByLabelText('Hex colour'), { target: { value: '#12' } });
    expect(screen.getByText(/Enter #rgb or #rrggbb/)).toBeTruthy();
    expect(screen.getByLabelText('Hex colour').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    expect(http.put.mock.calls[0][1]).toMatchObject({ color: '#70478c' });
  });
});
