import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ThemeTab from '../ThemeTab';

const state = vi.hoisted(() => ({ put: vi.fn(async () => ({ data: {} })) }));
vi.mock('axios', () => ({ default: { put: state.put, get: vi.fn() } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));

const settings = (manage: boolean) => ({ id: 1, key: 'ops', name: 'Ops', icon: 'Box', color: '#43539c', owners: [], builders: [],
  theme: { accent: '#ad630e' }, rights: { manage, build: true, admin: false } });

test('an owner saves the theme of the workspace', async () => {
  const saved = vi.fn();
  render(<ThemeTab settings={settings(true)} onSaved={saved} />);
  fireEvent.change(screen.getByLabelText('Header background'), { target: { value: '#1f2933' } });
  fireEvent.change(screen.getByLabelText('Shell'), { target: { value: 'dark' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(state.put).toHaveBeenCalledWith('/api/workspace-settings/ops/theme', { accent: '#ad630e', headerBackground: '#1f2933', mode: 'dark' }, { headers: {} });
});

test('an invalid colour cannot be saved; builders only read', () => {
  const { unmount } = render(<ThemeTab settings={settings(true)} onSaved={() => undefined} />);
  fireEvent.change(screen.getByLabelText('Accent'), { target: { value: 'red' } });
  expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  unmount();
  render(<ThemeTab settings={settings(false)} onSaved={() => undefined} />);
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  expect((screen.getByLabelText('Accent') as HTMLInputElement).disabled).toBe(true);
});
