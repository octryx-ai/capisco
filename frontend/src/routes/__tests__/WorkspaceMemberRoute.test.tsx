import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const state = vi.hoisted(() => ({ admin: false, workspaces: [] as any[] }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => r === 'ADMIN' && state.admin }) }));
vi.mock('../../hooks/useWorkspaces', () => ({ useWorkspaces: () => ({ workspaces: state.workspaces, loading: false }) }));

import WorkspaceMemberRoute from '../WorkspaceMemberRoute';

const mount = () => render(
  <MemoryRouter initialEntries={['/ontology']}>
    <Routes>
      <Route element={<WorkspaceMemberRoute />}>
        <Route path="/ontology" element={<p>editor</p>} />
      </Route>
      <Route path="/forbidden" element={<p>forbidden</p>} />
    </Routes>
  </MemoryRouter>
);

describe('the ontology editor route', () => {
  beforeEach(() => {
    state.admin = false;
    state.workspaces = [{ key: 'retail', myRole: null }];
  });

  it('opens for administrators', () => {
    state.admin = true;
    mount();
    expect(screen.getByText('editor')).toBeTruthy();
  });

  it('opens for an owner or a builder of a workspace', () => {
    state.workspaces = [{ key: 'retail', myRole: 'builder' }];
    mount();
    expect(screen.getByText('editor')).toBeTruthy();
  });

  it('sends a plain user to the forbidden page', () => {
    mount();
    expect(screen.getByText('forbidden')).toBeTruthy();
  });
});
