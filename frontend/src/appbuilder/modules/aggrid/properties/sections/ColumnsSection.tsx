import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Pin, PinOff, RefreshCw, Search } from 'lucide-react';
import { resolveI18n } from '../../../../utils/textResolve';
import { getColumnType } from '../../shared/gridColumnDefinitions';
import type { ColumnConfig } from '../../shared/types';
import { ColumnRow } from './columns/ColumnRow';
import { MappingListDialogs } from './columns/MappingListDialogs';
import { useMappingLists } from './columns/useMappingLists';
import { movedOrder, orderColumns, readConfigs, withColumnUpdate, withoutColumn, withSticky, withVisibility } from './columns/columnConfigStore';

interface ColumnsSectionProps {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
  fetchColumns: () => Promise<void>;
  isLoadingColumns: boolean;
  columnError: string | null;
  columns: string[];
  columnDataTypes: Record<string, string>;
  /** The column whose settings are open inline (one at a time). */
  activeColumnConfig: string | null;
  setActiveColumnConfig: (column: string | null) => void;
}

type ViewFilter = 'all' | 'visible' | 'hidden' | 'sticky' | 'notSticky';

/**
 * The grid's columns: one row per column (drag handle, type, name and label, pin / show / settings), bulk
 * actions, search and a view filter. A column's settings open inline under its row.
 */
export const ColumnsSection: React.FC<ColumnsSectionProps> = ({
  component,
  containerId,
  onUpdateComponent,
  fetchColumns,
  isLoadingColumns,
  columnError,
  columns,
  columnDataTypes,
  activeColumnConfig,
  setActiveColumnConfig
}) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewFilter>('all');
  const [dragged, setDragged] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const raw = component.properties?.columnConfigs;
  const configs = useMemo(() => readConfigs(raw), [raw]);
  const mappingLists = useMappingLists(() => readConfigs(component.properties?.columnConfigs));

  const writeProperties = (changes: Record<string, unknown>) =>
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, ...changes } });
  const writeConfigs = (next: string | null) => {
    if (next !== null) writeProperties({ columnConfigs: next });
  };
  const updateColumn = (field: string, updates: Partial<ColumnConfig>) => writeConfigs(withColumnUpdate(raw, field, updates));
  const setHidden = (map: Record<string, boolean>) => writeConfigs(withVisibility(raw, map));
  const setSticky = (map: Record<string, boolean>) => {
    const next = withSticky(raw, map);
    if (next === null) return;
    writeConfigs(next);
    // Update a live grid right away (the editor preview), as before.
    setTimeout(() => {
      const api = (window as any).agGridGlobal?.api;
      if (!document.querySelector('.ag-theme-alpine') || !api) return;
      Object.entries(map).forEach(([column, sticky]) => {
        try {
          api.setColumnPinned(column, sticky ? 'left' : null);
        } catch {
          console.warn('Could not update column pinning for', column);
        }
      });
    }, 10);
  };
  const all = (value: boolean) => Object.fromEntries(columns.map(column => [column, value]));

  const ordered = useMemo(() => orderColumns(columns, component.properties?.columnOrder), [columns, component.properties?.columnOrder]);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return ordered.filter(column => {
      const config = configs[column] || ({} as ColumnConfig);
      const hidden = config.hidden === true,
        sticky = config.sticky === true;
      if ((view === 'visible' && hidden) || (view === 'hidden' && !hidden) || (view === 'sticky' && !sticky) || (view === 'notSticky' && sticky)) return false;
      if (!needle) return true;
      return (
        column.toLowerCase().includes(needle) ||
        resolveI18n(config.title || '', t)
          .toLowerCase()
          .includes(needle)
      );
    });
  }, [ordered, configs, view, query, t]);

  const drop = (target: string) => {
    const next = dragged ? movedOrder(ordered, dragged, target) : null;
    if (next) writeProperties({ columnOrder: JSON.stringify(next) });
    setDragged(null);
  };

  return (
    <>
      <div className="apb-grid-toolbar">
        <span className="apb-prop-field__label apb-grid-toolbar__grow" data-prop-label>
          {t('props.table.columnConfig', { defaultValue: 'Column configuration' })}
        </span>
        <button type="button" className="apb-prop-link" onClick={() => fetchColumns()} disabled={isLoadingColumns}>
          {isLoadingColumns ? t('props.common.loading', { defaultValue: 'Loading...' }) : t('props.common.refresh', { defaultValue: 'Refresh' })}
        </button>
      </div>

      {columns.length > 0 && (
        <>
          <div className="apb-grid-bulk" role="group" aria-label={t('props.columns.management', { defaultValue: 'Column management' })}>
            <button type="button" className="apb-grid-btn apb-prop-button" disabled={isLoadingColumns} onClick={() => setHidden(all(false))}>
              <Eye size={14} aria-hidden="true" />
              <span>{t('props.table.showAll', { defaultValue: 'Show all' })}</span>
            </button>
            <button type="button" className="apb-grid-btn apb-prop-button" disabled={isLoadingColumns} onClick={() => setHidden(all(true))}>
              <EyeOff size={14} aria-hidden="true" />
              <span>{t('props.table.hideAll', { defaultValue: 'Hide all' })}</span>
            </button>
            <button type="button" className="apb-grid-btn apb-prop-button" disabled={isLoadingColumns} onClick={() => setSticky(all(true))}>
              <Pin size={14} aria-hidden="true" />
              <span>{t('props.table.pinAll', { defaultValue: 'Pin all' })}</span>
            </button>
            <button type="button" className="apb-grid-btn apb-prop-button" disabled={isLoadingColumns} onClick={() => setSticky(all(false))}>
              <PinOff size={14} aria-hidden="true" />
              <span>{t('props.table.pinNone', { defaultValue: 'Pin none' })}</span>
            </button>
          </div>
          <div className="apb-grid-toolbar">
            <div className="apb-grid-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                aria-label={t('props.columns.search', { defaultValue: 'Search columns...' })}
                placeholder={t('props.columns.search', { defaultValue: 'Search columns...' })}
              />
            </div>
            <select value={view} onChange={e => setView(e.target.value as ViewFilter)} aria-label={t('props.columns.view', { defaultValue: 'View:' })}>
              <option value="all">{t('props.columns.filterAll', { defaultValue: 'All' })}</option>
              <option value="visible">{t('props.columns.filterVisible', { defaultValue: 'Visible only' })}</option>
              <option value="hidden">{t('props.columns.filterHidden', { defaultValue: 'Hidden only' })}</option>
              <option value="sticky">{t('props.columns.filterPinned', { defaultValue: 'Pinned only' })}</option>
              <option value="notSticky">{t('props.columns.filterUnpinned', { defaultValue: 'Not pinned' })}</option>
            </select>
          </div>
          <div className="apb-grid-cols">
            {shown.length === 0 ? (
              <p className="apb-grid-cols__empty">
                {query || view !== 'all'
                  ? t('props.columns.noMatch', { defaultValue: 'No columns match the current filter settings.' })
                  : t('props.columns.noneAvailable', { defaultValue: 'No columns available.' })}
              </p>
            ) : (
              shown.map(column => (
                <ColumnRow
                  key={column}
                  ctx={{
                    componentId: component.id,
                    column,
                    config: configs[column] || { field: column },
                    configs,
                    columnType: getColumnType(column, configs, columnDataTypes),
                    columnDataTypes,
                    columns,
                    update: updates => updateColumn(column, updates)
                  }}
                  open={activeColumnConfig === column}
                  onToggleOpen={() => setActiveColumnConfig(activeColumnConfig === column ? null : column)}
                  onTogglePinned={() => setSticky({ [column]: configs[column]?.sticky !== true })}
                  onToggleHidden={() => setHidden({ [column]: configs[column]?.hidden !== true })}
                  onReset={() => writeConfigs(withoutColumn(raw, column))}
                  lists={{ lists: mappingLists.lists, loading: mappingLists.loading, onSaveAsList: mappingLists.startSaving }}
                  drag={{
                    onDragStart: () => setDragged(column),
                    onDrop: () => drop(column),
                    over: dragOver === column && dragged !== null && dragged !== column,
                    onDragOver: over => setDragOver(current => (over ? column : current === column ? null : current))
                  }}
                />
              ))
            )}
          </div>
        </>
      )}

      {isLoadingColumns ? (
        <p className="apb-grid-note apb-grid-note--info">{t('props.table.loadingColumns', { defaultValue: 'Loading columns...' })}</p>
      ) : (
        columns.length === 0 && (
          <div className="apb-grid-note apb-grid-note--warn">
            {columnError ||
              t('props.columns.noneAvailableHint', { defaultValue: 'No columns available. Please make sure a data source and a valid query are chosen.' })}
            {component.dataSource && component.properties?.query && (
              <div>
                <button type="button" className="apb-grid-btn apb-prop-button" onClick={() => fetchColumns()}>
                  <RefreshCw size={13} aria-hidden="true" /> {t('props.table.detectColumns', { defaultValue: 'Detect the columns from the data' })}
                </button>
              </div>
            )}
          </div>
        )
      )}

      <MappingListDialogs state={mappingLists} />
    </>
  );
};
