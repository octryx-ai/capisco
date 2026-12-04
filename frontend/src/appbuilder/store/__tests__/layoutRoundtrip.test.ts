/**
 * Round-trip test: layout in, editor state, layout out, and the output must equal the input.
 * Fixtures deliberately include keys the editor does not know (the bug that once dropped `settings.canvasMaxWidth`).
 */
import { act } from '@testing-library/react';
import { AxiosHeaders } from 'axios';

import { useAppBuilderStore } from '../../store';
import { fetchPageLayout, fetchPageRevisions, savePageLayout } from '../../services/designService';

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

const mockFetchPageLayout = vi.mocked(fetchPageLayout);
const backendUrl = 'https://example.test';
const headers = new AxiosHeaders({ Authorization: 'Bearer token' });

/**
 * A page as it is really stored: with settings, queries, containers - and with
 * keys that no form in the editor knows about.
 */
const pageLayout = {
  version: 1,
  containers: [
    {
      id: 'container-1',
      type: 'container',
      layout: 'full',
      layoutType: 'absolute-grid',
      minColumnWidth: 320,
      // No snapSize/autoCompact/dockingEnabled/dockingThreshold: unset
      // should stay unset.
      experimentalTileThrottle: { mode: 'gentle', threshold: 3 },
      components: [
        {
          id: 'grid-1',
          type: 'aggrid',
          gridX: 0,
          gridY: 0,
          gridWidth: 43,
          gridHeight: 12,
          properties: { query: 'SELECT 1' },
          notYetInventedProperty: 'bleibt stehen',
        },
      ],
    },
  ],
  queries: [
    { name: 'tickets', datasetId: '7', sql: 'SELECT * FROM tickets WHERE id = ${id}' },
  ],
  settings: {
    canvasMaxWidth: '1600',
    canvasMaxWidthType: 'px',
  },
  // A whole section that did not exist when the editor was built.
  future: { origin: 'Legacy-Import', checksum: 'abc123' },
};

const loadPage = async (layout: unknown) => {
  mockFetchPageLayout.mockResolvedValue({ layoutJson: JSON.stringify(layout, null, 2) });
  await act(async () => {
    await useAppBuilderStore.getState().loadPageLayout({ backendUrl, headers, pageId: 'page-1' });
  });
};

const savedLayout = () => JSON.parse(useAppBuilderStore.getState().buildLayoutJson());

describe('layout round trip: load, save, unchanged', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    act(() => {
      useAppBuilderStore.getState().setContainers([], { syncSelection: false });
      useAppBuilderStore.getState().setSettings({});
      useAppBuilderStore.getState().setLayoutDocument({});
      useAppBuilderStore.getState().setPageQueries([]);
    });
    window.localStorage.clear();
  });

  it('null test: saving without a change gives the same layout', async () => {
    await loadPage(pageLayout);

    expect(savedLayout()).toEqual(pageLayout);
  });

  it('keeps keys the editor does not know at all', async () => {
    await loadPage(pageLayout);
    const saved = savedLayout();

    // A whole unknown section at the top level
    expect(saved.future).toEqual({ origin: 'Legacy-Import', checksum: 'abc123' });
    // Unknown key on the container
    expect(saved.containers[0].experimentalTileThrottle).toEqual({ mode: 'gentle', threshold: 3 });
    // An unknown key on the component
    expect(saved.containers[0].components[0].notYetInventedProperty).toBe('bleibt stehen');
  });

  it('keeps the page settings - the reported loss', async () => {
    await loadPage(pageLayout);

    // Already on load the editor has to see the stored width, not its own
    // default: otherwise the value is lost before saving even begins.
    expect(useAppBuilderStore.getState().settings.canvasMaxWidth).toBe('1600');
    expect(savedLayout().settings).toEqual({ canvasMaxWidth: '1600', canvasMaxWidthType: 'px' });
  });

  it('writes no default values into containers that have none', async () => {
    await loadPage(pageLayout);
    const container = savedLayout().containers[0];

    expect(container).not.toHaveProperty('snapSize');
    expect(container).not.toHaveProperty('autoCompact');
    expect(container).not.toHaveProperty('dockingEnabled');
    expect(container).not.toHaveProperty('dockingThreshold');
  });

  it('writes no derived defaults into queries', async () => {
    await loadPage(pageLayout);
    const query = savedLayout().queries[0];

    expect(query).toEqual({ name: 'tickets', datasetId: '7', sql: 'SELECT * FROM tickets WHERE id = ${id}' });
    expect(query).not.toHaveProperty('runOnLoad');
    expect(query).not.toHaveProperty('dependsOn');
  });

  it('invents no empty sections', async () => {
    const plain = {
      version: 1,
      containers: [{ id: 'c1', type: 'container', layout: 'full', components: [] }],
    };
    await loadPage(plain);
    const saved = savedLayout();

    expect(saved).not.toHaveProperty('queries');
    expect(saved).not.toHaveProperty('settings');
    expect(saved).toEqual(plain);
  });

  it('writes only what the author changed', async () => {
    await loadPage(pageLayout);

    act(() => {
      useAppBuilderStore.getState().updateComponent('container-1', 'grid-1', {
        properties: { query: 'SELECT 2' },
      });
    });

    const saved = savedLayout();
    expect(saved.containers[0].components[0].properties.query).toBe('SELECT 2');
    // Everything else is unchanged
    expect(saved.containers[0].components[0].notYetInventedProperty).toBe('bleibt stehen');
    expect(saved.settings).toEqual(pageLayout.settings);
    expect(saved.future).toEqual(pageLayout.future);
    expect(saved.queries).toEqual(pageLayout.queries);
  });

  it('stays stable over repeated saves', async () => {
    await loadPage(pageLayout);
    const firstRun = useAppBuilderStore.getState().buildLayoutJson();

    // Second pass over the first one's result: identical character for character
    await loadPage(JSON.parse(firstRun));
    expect(useAppBuilderStore.getState().buildLayoutJson()).toBe(firstRun);
  });
});
