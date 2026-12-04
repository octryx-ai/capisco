import { executeDatasetQuery } from '../../utils/datasetService';
import { AppBuilderStateCreator, QueryRecord, QuerySlice } from '../types';
import { translate } from '../../utils/translate';

const MIN_PANEL_HEIGHT = 180;
const MAX_PANEL_HEIGHT = 600;
const DEFAULT_PANEL_HEIGHT = 280;
export const DEFAULT_QUERY_TEXT = 'SELECT * FROM table LIMIT 100';

const ensureRecord = (records: Record<string, QueryRecord>, datasetId: string): QueryRecord => {
  if (records[datasetId]) {
    return records[datasetId];
  }
  return {
    datasetId,
    queryText: DEFAULT_QUERY_TEXT,
    isRunning: false,
    error: null,
  };
};

export const createQuerySlice: AppBuilderStateCreator<QuerySlice> = (set, get) => ({
  queryPanel: {
    isExpanded: false,
    panelHeight: DEFAULT_PANEL_HEIGHT,
    isDragging: false,
    selectedDatasetId: null,
  },
  queryRecords: {},

  toggleQueryPanel: (value) => {
    set((state) => {
      state.queryPanel.isExpanded = typeof value === 'boolean' ? value : !state.queryPanel.isExpanded;
    }, false, 'appbuilder/query/toggleQueryPanel');
  },

  setQueryPanelHeight: (height) => {
    const clamped = Math.min(Math.max(height, MIN_PANEL_HEIGHT), MAX_PANEL_HEIGHT);
    set((state) => {
      state.queryPanel.panelHeight = clamped;
    }, false, 'appbuilder/query/setPanelHeight');
  },

  setQueryPanelDragging: (value) => {
    set((state) => {
      state.queryPanel.isDragging = value;
    }, false, 'appbuilder/query/setPanelDragging');
  },

  selectDatasetForQuery: (datasetId) => {
    set((state) => {
      state.queryPanel.selectedDatasetId = datasetId;
      if (datasetId) {
        const record = ensureRecord(state.queryRecords, datasetId);
        state.queryRecords[datasetId] = record;
      }
    }, false, 'appbuilder/query/selectDataset');
  },

  updateQueryText: (datasetId, queryText) => {
    set((state) => {
      const current = ensureRecord(state.queryRecords, datasetId);
      state.queryRecords[datasetId] = {
        ...current,
        queryText,
      };
    }, false, 'appbuilder/query/updateQueryText');
  },

  runDatasetQuery: async (datasetId: string) => {
    const state = get();
    const record = ensureRecord(state.queryRecords, datasetId);
    const queryText = record.queryText?.trim() || DEFAULT_QUERY_TEXT;

    set((draft) => {
      const current = ensureRecord(draft.queryRecords, datasetId);
      draft.queryRecords[datasetId] = {
        ...current,
        queryText,
        isRunning: true,
        error: null,
      };
    }, false, 'appbuilder/query/run/start');

    try {
      const result = await executeDatasetQuery(datasetId, queryText);
      const rows = Array.isArray(result?.data) ? result.data : Array.isArray(result?.rows) ? result.rows : [];
      const columns = Array.isArray(result?.columns)
        ? result.columns
        : rows.length > 0
        ? Object.keys(rows[0])
        : [];

      set((draft) => {
        const current = ensureRecord(draft.queryRecords, datasetId);
        draft.queryRecords[datasetId] = {
          ...current,
          queryText,
          isRunning: false,
          error: null,
          lastRunAt: new Date().toISOString(),
          result: {
            columns,
            rows,
            raw: result,
          },
        };
      }, false, 'appbuilder/query/run/success');
    } catch (error: any) {
      const message = error instanceof Error
        ? error.message
        : translate('editor.queryRunFailed', 'The query could not be run');
      set((draft) => {
        const current = ensureRecord(draft.queryRecords, datasetId);
        draft.queryRecords[datasetId] = {
          ...current,
          isRunning: false,
          error: message,
        };
      }, false, 'appbuilder/query/run/error');
    }
  },

  clearQueryResult: (datasetId) => {
    set((state) => {
      const current = ensureRecord(state.queryRecords, datasetId);
      state.queryRecords[datasetId] = {
        ...current,
        result: undefined,
        error: null,
      };
    }, false, 'appbuilder/query/clearResult');
  },
});
