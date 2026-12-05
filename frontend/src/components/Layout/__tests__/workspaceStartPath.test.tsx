/**
 * Opening a workspace always led to the start page; a workspace can now name its own start path (a page or route).
 * Only an address inside the application is followed.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import WorkspaceSwitcher from '../WorkspaceSwitcher';
import { workspaceStartPath } from '../../../hooks/useWorkspaces';

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: () => true }) }));
vi.mock('../../../hooks/useDynamicTranslation', () => ({
  default: () => ({ translate: (_key: string, fallback: string, params?: Record<string, unknown>) => String(fallback).replace(/\{(\w+)\}/g, (_m, k) => String(params?.[k] ?? '')) })
}));

const ops = { id: '1', key: 'ops', name: 'Operations', icon: 'Factory', color: '#2f736d', applications: [{ id: 1, name: 'Plant' }] };
const cockpit = { ...ops, id: '2', key: 'cockpit', name: 'Cockpit', startPath: '/page/12' };

const Where = () => <span data-testid="where">{useLocation().pathname}</span>;

test('only an address inside the application is a start path', () => {
  expect(workspaceStartPath(cockpit)).toBe('/page/12');
  expect(workspaceStartPath({ startPath: ' /apps/plant/cockpit ' })).toBe('/apps/plant/cockpit');
  for (const outside of [null, '', '//elsewhere.example', '/\\elsewhere.example', 'https://elsewhere.example', 'javascript:alert(1)']) {
    expect(workspaceStartPath({ startPath: outside })).toBe('/');
  }
});

test('switching to a workspace opens its start path, one without lands on the start page', () => {
  const onSelect = vi.fn();
  const switcher = (active: typeof ops) => (
    <MemoryRouter initialEntries={['/somewhere']}>
      <WorkspaceSwitcher workspaces={[ops, cockpit]} active={active} onSelect={onSelect} />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
  const { unmount } = render(switcher(ops));
  fireEvent.click(screen.getByRole('button', { name: /Operations/ }));
  fireEvent.click(screen.getByRole('button', { name: /Cockpit/ }));
  expect(onSelect).toHaveBeenCalledWith('cockpit');
  expect(screen.getByTestId('where').textContent).toBe('/page/12');
  unmount();

  render(switcher(cockpit));
  fireEvent.click(screen.getByRole('button', { name: /Cockpit/ }));
  fireEvent.click(screen.getByRole('button', { name: /Operations/ }));
  expect(screen.getByTestId('where').textContent).toBe('/');
});
