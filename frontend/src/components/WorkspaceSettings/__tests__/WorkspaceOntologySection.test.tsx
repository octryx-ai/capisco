import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));

import WorkspaceOntologySection from '../WorkspaceOntologySection';

const version = (versionNumber: number, state: string) => ({
  versionNumber, state, acceptedTypes: 13, acceptedRelations: 11, acceptedTimeEvents: 2, acceptedTaxonomies: 18, openSuggestions: 3
});
const mount = () => render(<MemoryRouter><WorkspaceOntologySection workspaceKey="retail" /></MemoryRouter>);

describe('the ontology in the workspace settings', () => {
  beforeEach(() => http.get.mockReset());

  it('shows the published version and draft, opens the editor and the objects of this workspace', async () => {
    http.get.mockResolvedValue({ data: { draft: version(2, 'DRAFT'), versions: [version(2, 'DRAFT'), version(1, 'PUBLISHED')], published: {} } });
    mount();
    expect(await screen.findByRole('link', { name: 'Published v1' })).toBeTruthy();
    expect(http.get).toHaveBeenCalledWith('/api/ontology/admin/workspaces/retail', { headers: {} });
    expect(screen.getByRole('link', { name: 'Draft v2 · 3 open' }).getAttribute('href')).toBe('/ontology?workspace=retail');
    expect(screen.getByRole('link', { name: 'Open editor' }).getAttribute('href')).toBe('/ontology?workspace=retail');
    expect(screen.getByRole('link', { name: 'Objects of this workspace' }).getAttribute('href')).toBe('/objects?workspace=retail');
    expect(screen.getByText('13 types · 11 relations · 18 taxonomies')).toBeTruthy();
    expect(screen.getByText('accepted: 13 types · 11 relations · 18 taxonomies')).toBeTruthy();
  });

  it('invites to detect one when the workspace has none, without an objects link', async () => {
    http.get.mockResolvedValue({ data: { draft: null, versions: [], published: {} } });
    mount();
    expect(await screen.findByText(/No ontology yet/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Objects of this workspace' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open editor' })).toBeTruthy();
  });
});
