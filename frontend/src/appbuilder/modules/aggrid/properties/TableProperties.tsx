import { useTranslation } from 'react-i18next';
import { ColorField, displayText, IconField, PropRow, PropSection, PropTitleSlot } from '../../../components/props';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ComponentPropertiesProps } from '../../registry';
import { Filter, Columns, LayoutGrid, Check, Zap, Type, Database, ListOrdered } from 'lucide-react';
import { GeneralSection } from './sections/GeneralSection';
import {
  actionBarSummary,
  actionColumnsSummary,
  columnsSummary,
  filtersSummary,
  generalSummary,
  gridOptionsSummary,
  paginationSummary,
  T as SummaryT
} from './summaries';
import './aggridProps.css';
import { detectColumnDataTypes, parseColumnConfigs } from '../shared/gridColumnDefinitions';
import { hasUnresolvedVars, substituteVarsSql } from '../../../utils/textResolve';
import { AgGridOptionsSection } from './sections/AgGridOptionsSection';
import { ActionColumnsSection } from './sections/ActionColumnsSection';
import { ColumnsSection } from './sections/ColumnsSection';
import { FiltersSection } from './sections/FiltersSection';
import { PaginationSection } from './sections/PaginationSection';
import { ActionBarSection } from './sections/ActionBarSection';
import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { dataSourceFetch } from '../../../utils/registeredQuery';
import { appendToSql, wrapSql } from '../../../utils/sqlWrap';
import { usePageQuery } from '../../../hooks/usePageData';

type ColumnProbeIssue = { kind: 'unresolved' | 'missingSource' | 'empty' } | { kind: 'load'; message: string; status?: number };
const columnProbeMessages = {
  unresolved: { key: 'unresolvedProbe', defaultValue: 'Required query context is missing. Select a record or provide the required page parameters.' },
  missingSource: { key: 'noDatasetOrQuery', defaultValue: 'No dataset, data source or query defined.' },
  empty: { key: 'noColumnsInResult', defaultValue: 'No columns found in the result data.' }
};
class ColumnProbeHttpError extends Error {
  constructor(readonly status: number) {
    super(`Server returned status: ${status}`);
  }
}

export const TableProperties: React.FC<ComponentPropertiesProps> = ({
  component: savedComponent,
  containerId,
  onUpdateComponent,
  dataSources = [],
  datasets = []
}) => {
  const { t } = useTranslation();
  // The inspector may display legacy defaults without silently mutating the draft.
  const component = savedComponent.properties
    ? savedComponent
    : {
        ...savedComponent,
        properties: {
          query: '', // Generated only by an explicit dataset selection
          showCheckbox: 'true', // Enable checkbox column by default
          stickyCheckbox: 'true', // Make checkbox column sticky by default
          enableRowSelection: 'true', // Enable row selection by default
          enableColumnResize: 'true', // Enable column resize by default
          enableColumnMove: 'true', // Enable column move by default
          enableSorting: 'true', // Enable sorting by default
          enableFilter: 'true', // Enable filtering by default
          theme: 'ag-theme-alpine', // Default theme
          rowHeight: '40', // Default row height
          headerHeight: '40', // Default header height
          animateRows: 'true', // Enable row animation
          pagination: 'true', // Enable pagination
          pageSize: '10' // Default page size
        }
      };
  const [activeColumnConfig, setActiveColumnConfig] = useState<string | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [columnDataTypes, setColumnDataTypes] = useState<Record<string, string>>({});
  const [isLoadingColumns, setIsLoadingColumns] = useState<boolean>(false);
  const [columnIssue, setColumnIssue] = useState<ColumnProbeIssue | null>(null);
  const columnError = columnIssue
    ? columnIssue.kind === 'load'
      ? t('props.table.columnLoadErrorDetail', {
          defaultValue: 'The columns could not be loaded: {{message}}',
          message:
            columnIssue.status === undefined
              ? columnIssue.message
              : t('editor.serverStatus', { defaultValue: 'Server returned status: {{status}}', status: columnIssue.status })
        })
      : t(`props.table.${columnProbeMessages[columnIssue.kind].key}`, { defaultValue: columnProbeMessages[columnIssue.kind].defaultValue })
    : null;
  const pageQuery = usePageQuery(component.properties?.queryName);

  // Only the source identity drives schema discovery, never formatting/callback changes.
  const sourceKey = JSON.stringify([
    component.id,
    containerId,
    component.dataset,
    component.dataSource,
    component.properties?.query,
    component.properties?.queryName,
    component.properties?.queryName ? [pageQuery.exists, pageQuery.loading, pageQuery.error, pageQuery.row ? Object.keys(pageQuery.row) : []] : null
  ]);
  const latest = useRef({ component, containerId, onUpdateComponent, sourceKey, pageQuery });
  latest.current = { component, containerId, onUpdateComponent, sourceKey, pageQuery };
  const probeGeneration = useRef(0),
    definitionGeneration = useRef(0);
  const probeAbort = useRef<AbortController | null>(null),
    definitionAbort = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const definitionTarget = useRef<{
    id: string;
    containerId: string;
    dataset: string;
    dataSource: string | undefined;
    query: string;
    queryName: string;
  } | null>(null);
  const definitionIsCurrent = useCallback(() => {
    const target = definitionTarget.current,
      now = latest.current;
    return (
      mounted.current &&
      !!target &&
      now.component.id === target.id &&
      now.containerId === target.containerId &&
      String(now.component.dataset || '') === target.dataset &&
      now.component.dataSource === target.dataSource &&
      String(now.component.properties?.query || '') === target.query &&
      String(now.component.properties?.queryName || '') === target.queryName
    );
  }, []);

  // Dataset-selection convenience is an explicit user edit, never a mount effect.
  const updateFromGeneral = useCallback(
    (id: string, parentId: string, updates: any) => {
      const before = latest.current;
      before.onUpdateComponent(id, parentId, updates);
      if (!Object.prototype.hasOwnProperty.call(updates, 'dataset')) return;
      definitionAbort.current?.abort();
      const generation = ++definitionGeneration.current,
        dataset = String(updates.dataset || '');
      if (
        !dataset ||
        dataset === String(before.component.dataset || '') ||
        String(before.component.properties?.query || '').trim() ||
        before.component.properties?.queryName
      ) {
        definitionTarget.current = null;
        return;
      }
      const controller = new AbortController();
      definitionAbort.current = controller;
      definitionTarget.current = {
        id,
        containerId: parentId,
        dataset,
        dataSource: before.component.dataSource,
        query: String(before.component.properties?.query || ''),
        queryName: String(before.component.properties?.queryName || '')
      };
      void (async () => {
        try {
          const response = await fetch(`${getBackendUrl()}/api/datasets/${dataset}`, {
            headers: getAuthHeaders(false),
            credentials: 'include',
            signal: controller.signal
          });
          if (!response.ok) return;
          const definition = await response.json();
          if (generation !== definitionGeneration.current || !definitionIsCurrent()) return;
          const query =
            definition.type === 'VIRTUAL' && typeof definition.query === 'string'
              ? definition.query
              : definition.type === 'STATIC' && typeof definition.tableName === 'string' && definition.tableName.trim()
                ? `SELECT * FROM ${definition.tableName}`
                : '';
          if (!query.trim()) return;
          const now = latest.current;
          now.onUpdateComponent(id, parentId, {
            properties: {
              ...now.component.properties,
              query,
              pagination: now.component.properties?.pagination ?? 'true',
              pageSize: now.component.properties?.pageSize ?? '50'
            }
          });
        } catch {
          /* Missing definitions do not authorize invented SQL. */
        }
      })();
    },
    [definitionIsCurrent]
  );

  const fetchColumns = useCallback(async () => {
    const source = latest.current,
      generation = ++probeGeneration.current;
    probeAbort.current?.abort();
    const controller = new AbortController();
    probeAbort.current = controller;
    const current = () => mounted.current && generation === probeGeneration.current && source.sourceKey === latest.current.sourceKey;
    const dataset = source.component.dataset,
      dataSource = source.component.dataSource;
    const query = String(source.component.properties?.query || '');
    setIsLoadingColumns(true);
    setColumnIssue(null);
    setColumns([]);
    setColumnDataTypes({});
    try {
      let result: any;
      if (source.component.properties?.queryName) {
        // The page-query hook owns provider/SQL execution. Read only its already-loaded, exactly named
        // rows; do not run ignored widget SQL.
        result = { rows: source.pageQuery.exists && !source.pageQuery.loading ? source.pageQuery.data : [] };
      } else if (query.trim() && (dataset || dataSource)) {
        // The executed projection owns its aliases, joins and computed fields,
        // even with zero rows. Dataset metadata is never its replacement schema.
        if (hasUnresolvedVars(query, (window as any).capiscoSelectedRow)) {
          if (current()) setColumnIssue({ kind: 'unresolved' });
          return;
        }
        const probeQuery = substituteVarsSql(query, (window as any).capiscoSelectedRow);
        // DatasetQueryService respects an authored trailing LIMIT. An outer
        // limit is needed so LIMIT 1000 in the page cannot enlarge this probe.
        const limitedQuery = appendToSql(wrapSql(probeQuery, 'column_preview'), 'LIMIT 1');
        const response = dataset
          ? await fetch(`${getBackendUrl()}/api/datasets/${dataset}/query`, {
              method: 'POST',
              headers: getAuthHeaders(true),
              credentials: 'include',
              signal: controller.signal,
              body: JSON.stringify({ query: limitedQuery, limit: 1 })
            })
          : await dataSourceFetch(String(dataSource), limitedQuery, { signal: controller.signal });
        if (!response.ok) throw new ColumnProbeHttpError(response.status);
        result = await response.json();
      } else if (dataset && !query.trim()) {
        const response = await fetch(`${getBackendUrl()}/api/datasets/${dataset}/columns/active`, {
          headers: getAuthHeaders(false),
          credentials: 'include',
          signal: controller.signal
        });
        if (!response.ok) throw new ColumnProbeHttpError(response.status);
        result = { columns: await response.json(), rows: [] };
      } else {
        if (current()) setColumnIssue({ kind: 'missingSource' });
        return;
      }
      if (!current()) return;
      const rows = Array.isArray(result?.rows) ? result.rows : Array.isArray(result?.data) ? result.data : [];
      const declared = Array.isArray(result?.columns) ? result.columns : [];
      const names = [
        ...new Set<string>(
          declared
            .map((column: any) => (typeof column === 'string' ? column : column?.name))
            .filter((name: unknown): name is string => typeof name === 'string' && name.trim().length > 0)
        )
      ];
      const schema = names.length ? names : rows.length ? Object.keys(rows[0]) : [];
      const types: Record<string, string> = rows.length ? detectColumnDataTypes(rows) : {};
      declared.forEach((column: any) => {
        if (column && typeof column.name === 'string' && typeof column.type === 'string') types[column.name] = column.type.toLowerCase();
      });
      setColumns(schema);
      setColumnDataTypes(types);
      setColumnIssue(schema.length ? null : { kind: 'empty' });
    } catch (error) {
      if (!current() || controller.signal.aborted) return;
      setColumnIssue({
        kind: 'load',
        message: error instanceof Error ? error.message : String(error),
        ...(error instanceof ColumnProbeHttpError ? { status: error.status } : {})
      });
      setColumns([]);
    } finally {
      if (current()) setIsLoadingColumns(false);
    }
  }, []);

  const probeIdentity = JSON.stringify([component.id, containerId, component.dataset, component.dataSource, component.properties?.queryName]);
  const lastProbe = useRef({ identity: probeIdentity, query: component.properties?.query });
  useEffect(() => {
    if (definitionTarget.current && !definitionIsCurrent()) {
      definitionAbort.current?.abort();
      definitionGeneration.current++;
      definitionTarget.current = null;
    }
    setActiveColumnConfig(null);
    const editedSql = lastProbe.current.identity === probeIdentity && lastProbe.current.query !== component.properties?.query;
    const probe = () => {
      lastProbe.current = { identity: probeIdentity, query: component.properties?.query };
      void fetchColumns();
    };
    const timer = editedSql ? setTimeout(probe, 500) : undefined;
    if (!editedSql) probe();
    return () => {
      clearTimeout(timer);
      probeGeneration.current++;
      probeAbort.current?.abort();
    };
  }, [sourceKey, fetchColumns, definitionIsCurrent, probeIdentity, component.properties?.query]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      probeGeneration.current++;
      definitionGeneration.current++;
      probeAbort.current?.abort();
      definitionAbort.current?.abort();
    };
  }, []);

  // Get column configurations
  const columnConfigs = parseColumnConfigs(component.properties?.columnConfigs);
  const provisionalColumns = !columns.length && !isLoadingColumns && columnError ? Object.keys(columnConfigs) : [];

  const summaryT = t as unknown as SummaryT;
  const shownColumns = columns.length ? columns : provisionalColumns;

  return (
    <>
      {/* Title, its icon and colour - the same choice as on the detail tile */}
      <PropSection
        id="aggrid.title"
        defaultOpen
        icon={<Type />}
        title={t('props.panel.titleSection', { defaultValue: 'Title' })}
        summary={[displayText(component.content, t as any), component.properties?.titleIcon].filter(Boolean).join(' · ')}
      >
        <PropTitleSlot />
        <IconField
          label={t('editor.titleIcon', { defaultValue: 'Title icon' })}
          value={component.properties?.titleIcon || ''}
          onChange={name => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, titleIcon: name || undefined } })}
        />
        <PropRow cols={2}>
          <ColorField
            label={t('props.common.iconColor', { defaultValue: 'Icon colour' })}
            value={component.properties?.titleIconColor || ''}
            fallback="#4a5058"
            resettable
            onChange={colour => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, titleIconColor: colour || undefined } })}
          />
        </PropRow>
      </PropSection>

      {/* Sections that load from the server (link targets, mapping lists, workflows,
          dialogs) mount on first opening - or while a settings search runs. */}
      <PropSection
        id="aggrid.general"
        lazy
        icon={<Database />}
        title={t('editor.sectionGeneral', { defaultValue: 'General' })}
        summary={generalSummary(component, summaryT, datasets)}
      >
        <GeneralSection
          component={component}
          containerId={containerId}
          onUpdateComponent={updateFromGeneral}
          fetchColumns={fetchColumns}
          isLoadingColumns={isLoadingColumns}
          dataSources={dataSources}
          datasets={datasets}
          columns={columns}
        />
      </PropSection>

      <PropSection
        id="aggrid.columns"
        lazy
        defaultOpen
        icon={<Columns />}
        title={t('editor.sectionColumns', { defaultValue: 'Columns' })}
        summary={columnsSummary(shownColumns, columnConfigs, summaryT, isLoadingColumns)}
      >
        {provisionalColumns.length > 0 && (
          <div role="status" className="apb-grid-note apb-grid-note--warn">
            <strong>{t('props.table.savedColumnsProvisional', { defaultValue: 'Saved column configuration (provisional)' })}</strong>
            <div>{columnError}</div>
          </div>
        )}
        <ColumnsSection
          component={component}
          containerId={containerId}
          onUpdateComponent={onUpdateComponent}
          fetchColumns={fetchColumns}
          isLoadingColumns={isLoadingColumns}
          columnError={columnError}
          columns={shownColumns}
          columnDataTypes={columnDataTypes}
          activeColumnConfig={activeColumnConfig}
          setActiveColumnConfig={setActiveColumnConfig}
        />
      </PropSection>

      <PropSection
        id="aggrid.gridOptions"
        icon={<LayoutGrid />}
        title={t('editor.sectionGridOptions', { defaultValue: 'Grid options' })}
        summary={gridOptionsSummary(component.properties, summaryT)}
      >
        <AgGridOptionsSection component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} />
      </PropSection>

      <PropSection
        id="aggrid.actionColumns"
        icon={<Check />}
        title={t('editor.actionColumns', { defaultValue: 'Action columns' })}
        summary={actionColumnsSummary(component.properties, summaryT)}
      >
        <ActionColumnsSection component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} />
      </PropSection>

      <PropSection
        id="aggrid.filters"
        icon={<Filter />}
        title={t('editor.sectionFilters', { defaultValue: 'Filters' })}
        summary={filtersSummary(component.properties, summaryT)}
      >
        <FiltersSection
          component={component}
          containerId={containerId}
          onUpdateComponent={onUpdateComponent}
          columns={columns}
          columnConfigs={columnConfigs}
          columnDataTypes={columnDataTypes}
        />
      </PropSection>

      <PropSection
        id="aggrid.pagination"
        icon={<ListOrdered />}
        title={t('editor.sectionPagination', { defaultValue: 'Pagination' })}
        summary={paginationSummary(component.properties, summaryT)}
      >
        <PaginationSection component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} />
      </PropSection>

      <PropSection
        id="aggrid.actionBar"
        lazy
        icon={<Zap />}
        title={t('editor.actionBar', { defaultValue: 'Action bar' })}
        summary={actionBarSummary(component.properties, summaryT)}
      >
        <ActionBarSection component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} />
      </PropSection>
    </>
  );
};
