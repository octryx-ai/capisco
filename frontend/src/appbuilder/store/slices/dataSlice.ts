import { AppBuilderStateCreator, DataSlice, LoadRevisionsOptions } from '../types';
import type { Revision } from '../../types/design';
import { DEFAULT_QUERY_TEXT } from './querySlice';
import { fetchDatasets } from '../../utils/datasetService';
import { fetchDataSources } from '../../utils/dataSourceService';
import { fetchPageRevisions } from '../../services/designService';
import type { PageRevision } from '../../services/designService';
import { translate } from '../../utils/translate';

const FALLBACK_DATASETS = [
  { id: 'sales_2024', name: 'Sales data 2024' },
  { id: 'customers', name: 'Customer data' },
  { id: 'products', name: 'Product catalog' },
];

const FALLBACK_DATASOURCES = [
  { id: 'mysql_main', name: 'MySQL main database' },
  { id: 'postgres_analytics', name: 'Postgres Analytics' },
  { id: 'oracle_legacy', name: 'Oracle Legacy System' },
];

const FALLBACK_REVISIONS: Revision[] = [
  {
    id: '1.3',
    name: 'Version 1.3',
    timestamp: '2025-03-26T10:30:00',
    author: 'Max',
    comment: 'Latest changes',
  },
  {
    id: '1.0',
    name: 'Version 1.0',
    timestamp: '2025-03-25T15:45:00',
    author: 'Max',
    comment: 'Initial release',
  },
];

const normalizeRevision = (revision: PageRevision): Revision => ({
  id: revision.id,
  name: revision.name ?? revision.id,
  timestamp: revision.timestamp ?? new Date().toISOString(),
  author: revision.author ?? 'System',
  comment: revision.comment ?? '',
});

const revisionRequests = new WeakMap<object, number>();

export const createDataSlice: AppBuilderStateCreator<DataSlice> = (set, get) => ({
  datasets: [],
  dataSources: [],
  revisions: [],
  currentRevisionId: null,
  loading: {
    page: false,
    datasets: false,
    dataSources: false,
    revisions: false,
  },
  errors: {
    page: null,
    datasets: null,
    dataSources: null,
    revisions: null,
  },

  setDatasets: (datasets) => {
    set((state) => {
      state.datasets = datasets;
      const selectedDatasetId = state.queryPanel.selectedDatasetId;
      const datasetIds = new Set(datasets.map((dataset) => dataset.id));

      if (selectedDatasetId && !datasetIds.has(selectedDatasetId)) {
        state.queryPanel.selectedDatasetId = datasets.length ? datasets[0].id : null;
      } else if (!selectedDatasetId && datasets.length > 0) {
        state.queryPanel.selectedDatasetId = datasets[0].id;
      }

      const activeDatasetId = state.queryPanel.selectedDatasetId;
      if (activeDatasetId && !state.queryRecords[activeDatasetId]) {
        state.queryRecords[activeDatasetId] = {
          datasetId: activeDatasetId,
          queryText: DEFAULT_QUERY_TEXT,
          isRunning: false,
          error: null,
        };
      }
    }, false, 'appbuilder/data/setDatasets');
  },

  setDataSources: (dataSources) => {
    set((state) => {
      state.dataSources = dataSources;
    }, false, 'appbuilder/data/setDataSources');
  },

  setRevisions: (revisions) => {
    set((state) => {
      state.revisions = revisions;
      const currentRevisionExists = revisions.some((revision) => revision.id === state.currentRevisionId);
      if (!currentRevisionExists) {
        state.currentRevisionId = revisions.length ? revisions[0].id : null;
      }
    }, false, 'appbuilder/data/setRevisions');
  },

  addRevision: (revision) => {
    set((state) => {
      const exists = state.revisions.some((item) => item.id === revision.id);
      if (!exists) {
        state.revisions.unshift(revision);
      }
      state.currentRevisionId = revision.id;
    }, false, 'appbuilder/data/addRevision');
  },

  setCurrentRevision: (revisionId) => {
    const { revisions } = get();
    if (revisionId && !revisions.some((revision) => revision.id === revisionId)) {
      return;
    }
    set((state) => {
      state.currentRevisionId = revisionId;
    }, false, 'appbuilder/data/setCurrentRevision');
  },

  setLoading: (key, value) => {
    set((state) => {
      state.loading[key] = value;
      if (value) {
        state.errors[key] = null;
      }
    }, false, 'appbuilder/data/setLoading');
  },

  setError: (key, value) => {
    set((state) => {
      state.errors[key] = value;
      if (value) {
        state.loading[key] = false;
      }
    }, false, 'appbuilder/data/setError');
  },

  resetDataState: () => {
    set((state) => {
      state.datasets = [];
      state.dataSources = [];
      state.revisions = [];
      state.currentRevisionId = null;
      state.loading = {
        page: false,
        datasets: false,
        dataSources: false,
        revisions: false,
      };
      state.errors = {
        page: null,
        datasets: null,
        dataSources: null,
        revisions: null,
      };
    }, false, 'appbuilder/data/reset');
  },

  loadDatasets: async () => {
    const { setLoading, setError, setDatasets } = get();
    setLoading('datasets', true);
    setError('datasets', null);

    try {
      const datasets = await fetchDatasets();
      setDatasets(datasets);
    } catch (error) {
      console.error('Error loading datasets:', error);
      setError('datasets', translate('editor.datasetsLoadFailed', 'The datasets could not be loaded'));
      setDatasets(FALLBACK_DATASETS);
    } finally {
      setLoading('datasets', false);
    }
  },

  loadDataSources: async () => {
    const { setLoading, setError, setDataSources } = get();
    setLoading('dataSources', true);
    setError('dataSources', null);

    try {
      const dataSources = await fetchDataSources();
      setDataSources(dataSources);
    } catch (error) {
      console.error('Error loading data sources:', error);
      setError('dataSources', translate('editor.dataSourcesLoadFailed', 'The data sources could not be loaded'));
      setDataSources(FALLBACK_DATASOURCES);
    } finally {
      setLoading('dataSources', false);
    }
  },

  loadRevisions: async ({ backendUrl, headers, pageId }: LoadRevisionsOptions) => {
    const request = (revisionRequests.get(get) ?? 0) + 1;
    revisionRequests.set(get, request);
    const isCurrent = () => revisionRequests.get(get) === request;
    const { setLoading, setError, setRevisions, setCurrentRevision } = get();
    setLoading('revisions', true);
    setError('revisions', null);

    try {
      const revisionList = await fetchPageRevisions(backendUrl, headers, pageId);
      if (!isCurrent()) return [];
      const normalized = revisionList.map(normalizeRevision);

      setRevisions(normalized);
      // setRevisions preserves the revision identified by the loaded layout.
      // Do not overwrite it with the newest published revision.

      return normalized;
    } catch (error) {
      if (!isCurrent()) return [];
      console.error('Error loading revisions:', error);
      setError('revisions', translate('editor.revisionsLoadFailed', 'The revisions could not be loaded'));
      setRevisions(FALLBACK_REVISIONS);
      if (FALLBACK_REVISIONS.length > 0) {
        setCurrentRevision(FALLBACK_REVISIONS[0].id);
      }
      return FALLBACK_REVISIONS;
    } finally {
      if (isCurrent()) setLoading('revisions', false);
    }
  },
});
