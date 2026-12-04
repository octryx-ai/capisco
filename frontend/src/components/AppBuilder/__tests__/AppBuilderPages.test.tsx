/**
 * Page catalog smoke test: pages are grouped by application and the row actions open their windows.
 * All data is invented.
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { get } = vi.hoisted(() => ({
  get: vi.fn((url: string) => {
    if (url.endsWith('/api/applications')) {
      return Promise.resolve({ data: [{ id: 5, name: 'Invented app', type: 'BUILDER', active: true }] });
    }
    if (url.endsWith('/versions')) {
      return Promise.resolve({ data: [{ id: '2.0', isPublished: true, author: 'ann' }, { id: '1.0', isPublished: true, author: 'bob' }] });
    }
    return Promise.resolve({ data: [
      { id: 11, name: 'Overview', slug: 'overview', applicationId: 5, activeVersion: 2000 },
      { id: 12, name: 'Loose page', draftVersion: 3 }
    ] });
  })
}));

vi.mock('axios', () => ({ default: { get, put: vi.fn(), post: vi.fn(), delete: vi.fn() } }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string; [k: string]: unknown }) => {
      const text = options?.defaultValue ?? key;
      return text.replace(/\{\{(\w+)\}\}/g, (_m, name) => String(options?.[name] ?? ''));
    }
  })
}));

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ getBackendUrl: () => 'http://backend.invalid', getApiHeaders: () => ({}) })
}));

vi.mock('../../../appbuilder/components/panels/GenerateDashboardModal', () => ({ GenerateDashboardModal: () => null }));
vi.mock('../../../appbuilder/components/PagePermissionsDialog', () => ({ default: () => null }));
vi.mock('../../../appbuilder/components/PageCheckDialog', () => ({ default: () => null }));

import AppBuilderPages from '../AppBuilderPages';

const renderPage = () => render(<MemoryRouter><AppBuilderPages /></MemoryRouter>);

describe('AppBuilderPages', () => {
  it('groups pages by application and filters them', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Invented app'));
    expect(screen.getByText('Overview')).toBeTruthy();
    expect(screen.getByText('v2.0')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Filter pages by name, slug or ID…'), { target: { value: 'loose' } });
    expect(screen.getByText('Loose page')).toBeTruthy();
    expect(screen.queryByText('Overview')).toBeNull();
  });

  it('opens the version history and the rename fields of a row', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Invented app'));
    const row = screen.getByText('Overview').closest('tr') as HTMLElement;

    fireEvent.click(within(row).getByLabelText('Versions'));
    const dialog = await screen.findByText('Versions of "Overview"');
    expect(dialog).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('Activate')).toBeTruthy();

    fireEvent.click(within(row).getByLabelText('Rename'));
    expect(screen.getByDisplayValue('overview')).toBeTruthy();
  });
});
