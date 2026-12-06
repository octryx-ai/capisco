import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { editorLink, creatorLink, requestedEditorTarget } from '../editorLinks';
import { canOpenWorkspaceSettings, showsPlatformMenu } from '../workspaceRights';
import { useBuilderWorkspace } from '../../WorkspaceOwnership/useBuilderWorkspace';

const { state } = vi.hoisted(() => ({ state: { setActive: vi.fn(), active: null as any } }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
vi.mock('../../WorkspaceOwnership/ownershipApi', () => ({
  fetchBuildableWorkspaces: () => Promise.resolve({ admin: false, workspaces: [
    { id: 3, key: 'ops', name: 'Operations' }, { id: 4, key: 'eng', name: 'Engineering' }] })
}));
vi.mock('../../../hooks/useWorkspaces', () => ({
  useWorkspaces: () => ({ active: state.active, setActive: state.setActive,
    workspaces: [{ key: 'ops' }, { key: 'eng' }] })
}));

const inRoute = (path: string) => ({ children }: { children: React.ReactNode }) =>
  <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>;

describe('editors opened from the workspace settings', () => {
  beforeEach(() => {
    state.setActive.mockReset();
    state.active = { id: 3, key: 'ops' };
  });

  it('work in the workspace named in the address and make it the active one', async () => {
    const { result } = renderHook(() => useBuilderWorkspace(), { wrapper: inRoute('/workflows/7/edit?workspace=eng') });
    await waitFor(() => expect(result.current.workspaceId).toBe(4));
    expect(state.setActive).toHaveBeenCalledWith('eng');
  });

  it('follow the active workspace without an address context', async () => {
    const { result } = renderHook(() => useBuilderWorkspace(), { wrapper: inRoute('/workflows') });
    await waitFor(() => expect(result.current.workspaceId).toBe(3));
    expect(state.setActive).not.toHaveBeenCalled();
  });

  it('link every content row to its editor with the workspace as context', () => {
    expect(editorLink('page', 12, 'ops')).toBe('/appbuilder/12/edit?workspace=ops');
    expect(editorLink('workflow', 5, 'ops')).toBe('/workflows/5/edit?workspace=ops');
    expect(editorLink('dataset', 8, 'ops')).toBe('/data-management/datasets?workspace=ops&open=8');
    expect(editorLink('mappingList', 2, 'ops')).toBe('/reference-lists?workspace=ops&open=2');
    expect(editorLink('application', 1, 'ops')).toBe('/appbuilder?workspace=ops&application=1');
    expect(creatorLink('workflow', 'ops')).toBe('/workflows/create?workspace=ops');
    expect(requestedEditorTarget('?workspace=ops&open=8')).toBe(8);
    expect(requestedEditorTarget('?open=new')).toBe('new');
    expect(requestedEditorTarget('?open=x')).toBeNull();
  });
});

describe('workspace rights in the shell', () => {
  it('offers the settings to owners, builders and administrators of business workspaces only', () => {
    expect(canOpenWorkspaceSettings({ key: 'ops', myRole: null }, false)).toBe(false);
    expect(canOpenWorkspaceSettings({ key: 'ops', myRole: 'builder' }, false)).toBe(true);
    expect(canOpenWorkspaceSettings({ key: 'ops', myRole: 'owner' }, false)).toBe(true);
    expect(canOpenWorkspaceSettings({ key: 'ops' }, true)).toBe(true);
    expect(canOpenWorkspaceSettings({ key: 'administration', builtIn: true }, true)).toBe(false);
    expect(canOpenWorkspaceSettings({ key: 'applications', virtual: true }, true)).toBe(false);
  });

  it('shows the platform menu in Administration only', () => {
    expect(showsPlatformMenu({ key: 'ops' })).toBe(false);
    expect(showsPlatformMenu({ key: 'administration', builtIn: true })).toBe(true);
    expect(showsPlatformMenu(null)).toBe(true);
  });
});
