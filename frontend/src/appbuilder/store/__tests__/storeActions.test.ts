import { act } from '@testing-library/react';
import { AxiosHeaders } from 'axios';

import { useAppBuilderStore } from '../../store';
import type { Container } from '../../types';

import {
  fetchPageLayout,
  fetchPageRevisions,
  savePageLayout,
  publishPageLayout,
} from '../../services/designService';
import { fetchDatasets } from '../../utils/datasetService';
import { fetchDataSources } from '../../utils/dataSourceService';

// vi.mock instead of jest.mock: only vi.mock is hoisted above the imports.
// With jest.mock the replacement only happened AFTER the services were
// imported - so the tests called the real fetch calls.
vi.mock('../../services/designService', () => ({
  fetchPageLayout: vi.fn(),
  fetchPageRevisions: vi.fn(),
  savePageLayout: vi.fn(),
  publishPageLayout: vi.fn(),
}));

vi.mock('../../utils/datasetService', () => ({
  fetchDatasets: vi.fn(),
  executeDatasetQuery: vi.fn(),
}));

vi.mock('../../utils/dataSourceService', () => ({
  fetchDataSources: vi.fn(),
}));

const mockFetchPageLayout = vi.mocked(fetchPageLayout);
const mockFetchPageRevisions = vi.mocked(fetchPageRevisions);
const mockSavePageLayout = vi.mocked(savePageLayout);
const mockPublishPageLayout = vi.mocked(publishPageLayout);
const mockFetchDatasets = vi.mocked(fetchDatasets);
const mockFetchDataSources = vi.mocked(fetchDataSources);

const backendUrl = 'https://example.test';
const headers = new AxiosHeaders({ Authorization: 'Bearer token' });

const resetStore = () => {
  const state = useAppBuilderStore.getState();

  act(() => {
    state.setContainers([], { syncSelection: true });
    state.setSettings({});
    state.clearSelection();
    state.clearHistory();
    state.resetDataState();
    state.setMode('edit');
    state.setActiveSidebar('components');
    state.toggleLeftPanel(true);
    state.toggleRightPanel(false);
    state.setIsDraggingPaletteItem(false);
    state.setRevisionDropdownOpen(false);
    state.setRightSidebarWidth(320);
    state.setIsResizingRightSidebar(false);
    state.setSearchQuery('');
    state.hideJsonDiff();
    state.closeSaveDialog();
    state.toggleQueryPanel(false);
    state.setQueryPanelHeight(280);
    state.setQueryPanelDragging(false);
    state.selectDatasetForQuery(null);
    state.resetSubContainerWidths();
    state.resetSubContainerHeights();
    state.setCurrentDragCanvasId(null);
    useAppBuilderStore.setState({ queryRecords: {} });
  });
  window.localStorage.clear();
};

describe('AppBuilder store async actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  test('loadPageLayout applies fetched layout and settings', async () => {
    const layoutJson = JSON.stringify({
      containers: [
        {
          id: 'container-1',
          components: [],
        },
      ],
    });

    mockFetchPageLayout.mockResolvedValue({
      layoutJson,
      settings: { title: 'Reports', description: 'Quarterly KPI' },
    });

    await useAppBuilderStore.getState().loadPageLayout({
      backendUrl,
      headers,
      pageId: 'page-1',
    });

    const { containers, settings, loading } = useAppBuilderStore.getState();

    expect(mockFetchPageLayout).toHaveBeenCalledWith(backendUrl, headers, 'page-1');
    expect(containers).toHaveLength(1);
    // Loading does not write editor defaults into the containers: a value that
    // is not set stays unset, and the default applies while reading (snapSizeOf).
    expect((containers[0] as Container).snapSize).toBeUndefined();
    expect(settings.title).toBe('Reports');
    expect(loading.page).toBe(false);
  });

  test('loadPageLayout falls back to local draft on error', async () => {
    const fallbackKey = 'appbuilder-page-page-1';
    const fallbackDraft = {
      containers: [
        {
          id: 'fallback-container',
          components: [],
        },
      ],
      settings: { title: 'Offline Draft', description: 'Draft copy' },
    };

    window.localStorage.setItem(fallbackKey, JSON.stringify(fallbackDraft));
    mockFetchPageLayout.mockRejectedValue(new Error('network down'));

    await useAppBuilderStore.getState().loadPageLayout({
      backendUrl,
      headers,
      pageId: 'page-1',
    });

    const state = useAppBuilderStore.getState();
    expect(state.containers).toHaveLength(1);
    expect(state.containers[0].id).toBe('fallback-container');
    expect(state.settings.title).toBe('Offline Draft');
  });

  test('savePageLayoutDraft stores layout remotely and refreshes revisions', async () => {
    mockSavePageLayout.mockResolvedValue({ version: '2.0.0' });
    mockFetchPageRevisions.mockResolvedValue([
      { id: '2.0.0', name: 'Version 2.0.0', timestamp: '2025-10-07T08:00:00Z', author: 'Alice', comment: 'Update' },
    ]);

    useAppBuilderStore.setState({ settings: { title: 'Dashboard' } });

    await useAppBuilderStore.getState().savePageLayoutDraft({
      backendUrl,
      headers,
      pageId: 'page-1',
      layoutJson: '{"containers":[]}',
      meta: { author: 'Alice', comment: 'Update' },
    });

    const state = useAppBuilderStore.getState();
    expect(mockSavePageLayout).toHaveBeenCalledWith(backendUrl, headers, 'page-1', '{"containers":[]}', {
      author: 'Alice',
      comment: 'Update',
    });
    expect(mockFetchPageRevisions).toHaveBeenCalled();
    expect(state.revisions).toHaveLength(1);
    expect(state.revisions[0].comment).toBe('Update');
    expect(state.errors.page).toBeNull();
  });

  test('savePageLayoutDraft caches layout locally on error', async () => {
    mockSavePageLayout.mockRejectedValue(new Error('backend unavailable'));
    useAppBuilderStore.setState({ settings: { title: 'Draft' } });

    await useAppBuilderStore.getState().savePageLayoutDraft({
      backendUrl,
      headers,
      pageId: 'page-1',
      layoutJson: '{"containers":[]}',
    }).catch(() => undefined);

    const cached = window.localStorage.getItem('appbuilder-page-page-1');
    expect(cached).not.toBeNull();
    expect(useAppBuilderStore.getState().errors.page).toBe('The layout could not be saved');
  });

  test('publishPageLayoutVersion propagates errors', async () => {
    mockPublishPageLayout.mockRejectedValue(new Error('forbidden'));

    await useAppBuilderStore.getState().publishPageLayoutVersion({
      backendUrl,
      headers,
      pageId: 'page-1',
      author: 'Alice',
    }).catch(() => undefined);

    expect(mockPublishPageLayout).toHaveBeenCalled();
    expect(useAppBuilderStore.getState().errors.page).toBe('The layout could not be published');
  });

  test('loadDatasets falls back to demo data when API fails', async () => {
    mockFetchDatasets.mockRejectedValue(new Error('timeout'));

    await useAppBuilderStore.getState().loadDatasets();

    const state = useAppBuilderStore.getState();
    expect(state.datasets).toHaveLength(3);
    expect(state.errors.datasets).toBe('The datasets could not be loaded');
  });

  test('loadDataSources falls back to demo data when API fails', async () => {
    mockFetchDataSources.mockRejectedValue(new Error('timeout'));

    await useAppBuilderStore.getState().loadDataSources();

    const state = useAppBuilderStore.getState();
    expect(state.dataSources).toHaveLength(3);
    expect(state.errors.dataSources).toBe('The data sources could not be loaded');
  });
});

