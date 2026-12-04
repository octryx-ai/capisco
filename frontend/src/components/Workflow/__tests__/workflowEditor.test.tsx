import React from 'react';
import {render, screen, cleanup, waitFor} from '@testing-library/react';
import {it, expect, vi, afterEach} from 'vitest';
import {MemoryRouter, Route, Routes} from 'react-router-dom';

const {getMock} = vi.hoisted(() => ({getMock: vi.fn()}));
vi.mock('axios', () => ({default: {get: getMock, post: vi.fn()}}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string, o?: string | {defaultValue?: string}) => (typeof o === 'string' ? o : o?.defaultValue ?? key)}),
}));
vi.mock('../../../hooks/useDynamicTranslation', () => ({
  default: () => ({translate: (_key: string, fallback: string) => fallback}),
}));
vi.mock('../../../context/AuthContext', () => {
  const getBackendUrl = () => '';
  const getApiHeaders = () => ({});
  return {useAuth: () => ({getBackendUrl, getApiHeaders})};
});
vi.mock('../../../context/ConfirmContext', () => ({useConfirm: () => vi.fn()}));

import WorkflowEditor from '../WorkflowEditor';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('opens an empty editor for a new workflow and loads the pick lists', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ok: true, json: () => Promise.resolve([])})));
  getMock.mockImplementation((url: string) => Promise.resolve({data: url.endsWith('/available-roles') ? [{roleName: 'ADMIN'}] : []}));

  render(
    <MemoryRouter initialEntries={['/workflows/new']}>
      <Routes><Route path="/workflows/new" element={<WorkflowEditor/>}/></Routes>
    </MemoryRouter>
  );

  await waitFor(() => expect(getMock).toHaveBeenCalledWith('/api/workflows', expect.anything()));
  expect(getMock).toHaveBeenCalledWith('/api/menu/available-roles', expect.anything());
  expect(document.title).toBe('Create Workflow');
  expect(screen.queryByText('Node Properties')).toBeNull();
});
