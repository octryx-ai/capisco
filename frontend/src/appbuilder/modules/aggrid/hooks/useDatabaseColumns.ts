import React, { useCallback } from 'react';
import { ColDef } from 'ag-grid-community';
import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { hasUnresolvedVars } from '../../../utils/textResolve';
import { useAppBuilderStore } from '../../../store';
import { wrapSql, appendToSql } from '../../../utils/sqlWrap';
import { translate } from '../../../utils/translate';
import { sqlForVars, datasetFetch, dataSourceFetch } from '../../../utils/registeredQuery';
import type { ComponentLike } from './useTableColumns';

interface UseDatabaseColumnsOptions {
  component: ComponentLike;
  latestColumnSource: React.MutableRefObject<string>;
  columnSourceKey: string;
  editMode: boolean;
  setColumns: React.Dispatch<React.SetStateAction<string[]>>;
  setColumnDefs: React.Dispatch<React.SetStateAction<ColDef<any, any>[]>>;
  createFilteredColumnDefs: (allColumns: string[], data: any[]) => ColDef[];
  setError: (value: string | null) => void;
}

export function useDatabaseColumns({
  component,
  latestColumnSource,
  columnSourceKey,
  editMode,
  setColumns,
  setColumnDefs,
  createFilteredColumnDefs,
  setError
}: UseDatabaseColumnsOptions) {
  const loadColumnsFromDatabase = useCallback(async (): Promise<string[]> => {
    // Path 1: named page query - derive the columns from its first row,
    // without sending a second query.
    const queryName = component.properties?.queryName;
    if (queryName) {
      const store = useAppBuilderStore.getState();
      if (store.pageQueries?.[queryName]) {
        // Schema discovery consumes the named result too. Otherwise a grid
        // mounted in a later section immediately expires the data snapshot
        // that its data loader just reused, repeating the whole context chain.
        const rows = store.pageQueries[queryName].reuseOnSameSqlFilters
          ? await store.runPageQuery(queryName, { reuseSnapshot: true })
          : await store.runPageQuery(queryName);
        if (Array.isArray(rows) && rows.length > 0) {
          return Object.keys(rows[0]);
        }
        return [];
      }
    }

    // Provisional headers while the data request runs, from the sparse columnConfigs (not the result schema).
    // TableComponent replaces them with the response's actual columns, also for empty results.
    const configuredColumns = component.properties?.columnConfigs;
    if (configuredColumns) {
      const configText =
        typeof configuredColumns === 'string'
          ? (() => {
              try {
                return JSON.parse(configuredColumns);
              } catch {
                return null;
              }
            })()
          : configuredColumns;
      const fields = configText && typeof configText === 'object' ? Object.keys(configText).filter(f => f && f !== 'undefined') : [];
      if (fields.length > 0) {
        return fields;
      }
    }

    const datasetId = (component as any).dataset;
    const hasDataset = !!datasetId;
    const hasDataSource = !!component.dataSource;
    const baseQuery = component.properties?.query;

    if (!hasDataset && !hasDataSource) {
      return [];
    }

    if (!baseQuery) {
      return [];
    }

    // Placeholders MUST be substituted for the column probe as well
    // (${field}/${param.x}/${filter.x}), otherwise the literal "${...}" ends
    // up in the SQL and Postgres fails on the cast. As when loading data: as
    // long as placeholders have no value the query is incomplete - better no
    // columns than a server error.
    if (hasUnresolvedVars(baseQuery, (window as any).capiscoSelectedRow)) {
      return [];
    }
    const trimmedQuery = sqlForVars(baseQuery.trim().replace(/;$/, ''), (window as any).capiscoSelectedRow);

    try {
      if (hasDataset) {
        const requestBody: any = {
          query: trimmedQuery,
          limit: 1
        };

        const response = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify(requestBody),
          credentials: 'include'
        });

        if (response.ok) {
          const result = await response.json();
          const columnsFromResult: string[] = Array.isArray(result.columns) ? result.columns.map((col: any) => col?.name || col) : [];
          if (columnsFromResult.length > 0) {
            return columnsFromResult;
          }

          const sampleRow = Array.isArray(result.rows) && result.rows.length > 0 ? result.rows[0] : null;
          if (sampleRow) {
            return Object.keys(sampleRow);
          }
        }
      }

      if (hasDataSource) {
        // Via wrapSql/appendToSql, so that the bracket and LIMIT do not end up
        // inside a line comment at the end of the query.
        const limitedQuery = appendToSql(wrapSql(trimmedQuery, 'column_preview'), 'LIMIT 1');
        const response = await dataSourceFetch(String(component.dataSource), limitedQuery);

        if (response.ok) {
          const result = await response.json();
          const sampleRow = Array.isArray(result?.data) && result.data.length > 0 ? result.data[0] : null;
          if (sampleRow) {
            return Object.keys(sampleRow);
          }

          if (Array.isArray(result?.columns) && result.columns.length > 0) {
            return result.columns.map((col: any) => col?.name || col);
          }
        }
      }

      return [];
    } catch (error) {
      console.error('Error loading columns from database:', error);
      return [];
    }
  }, [component.dataSource, (component as any).dataset, component.properties?.query, component.properties?.queryName, component.properties?.columnConfigs]);

  const loadColumns = useCallback(async () => {
    try {
      let resolvedColumns: string[] = await loadColumnsFromDatabase();
      if (latestColumnSource.current !== columnSourceKey) return;

      const applyPreferredOrder = () => {
        try {
          const rawOrder = component.properties?.columnOrder;
          const parsed = rawOrder ? (Array.isArray(rawOrder) ? rawOrder : JSON.parse(rawOrder)) : [];
          if (Array.isArray(parsed) && parsed.length > 0) {
            const preferred = parsed.filter((col: string) => resolvedColumns.includes(col));
            const remainder = resolvedColumns.filter(col => !preferred.includes(col));
            resolvedColumns = [...preferred, ...remainder];
          }
        } catch (error) {
          console.warn('Error applying preferred column order:', error);
        }
      };

      if (resolvedColumns.length === 0 && component.properties?.columnOrder) {
        try {
          const columnOrder = JSON.parse(component.properties.columnOrder);
          if (Array.isArray(columnOrder)) {
            resolvedColumns = columnOrder;
          }
        } catch (error) {
          console.warn('Error parsing columnOrder, falling back to columnConfigs');
        }
      } else if (resolvedColumns.length > 0) {
        applyPreferredOrder();
      }

      if (resolvedColumns.length === 0 && component.properties?.columnConfigs) {
        try {
          const columnConfigs = JSON.parse(component.properties.columnConfigs);
          if (typeof columnConfigs === 'object') {
            resolvedColumns = Object.keys(columnConfigs);
          }
        } catch (error) {
          console.warn('Error parsing columnConfigs');
        }
      }

      if (resolvedColumns.length === 0 && editMode) {
        resolvedColumns = ['column1', 'column2', 'column3'];
      }

      if (resolvedColumns.length > 0) {
        setColumns(resolvedColumns);
        setColumnDefs(createFilteredColumnDefs(resolvedColumns, []));
        setError(null);
      } else {
        setError(translate('table.noColumnsInConfig', 'No columns found in the configuration'));
      }
    } catch (error) {
      if (latestColumnSource.current !== columnSourceKey) return;
      const errorMessage = error instanceof Error ? error.message : translate('table.columnConfigLoadFailed', 'The column configuration could not be loaded');
      setError(errorMessage);
    }
  }, [
    component.properties?.columnOrder,
    component.properties?.columnConfigs,
    createFilteredColumnDefs,
    editMode,
    loadColumnsFromDatabase,
    setColumns,
    setColumnDefs,
    setError,
    columnSourceKey
  ]);

  return {
    loadColumnsFromDatabase,
    loadColumns
  };
}
