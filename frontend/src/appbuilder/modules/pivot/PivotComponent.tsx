import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, RefreshCw } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n } from '../../utils/textResolve';
import { useAppBuilderStore } from '../../store';
import { useVizTheme } from '../../viz/useVizTheme';
import { ChartFrame } from '../../viz/ChartFrame';
import { MARKS, sequentialStep, inkOnFill } from '../../viz/theme';
import { applyFormat, tabularNums } from '../../viz/format';
import {
  AGG_FNS,
  aggLabel,
  buildPivotSql,
  buildPivotTable,
  measureAlias,
  pivotToCsv,
  rowKeyString,
  withSubtotals,
  AggFn,
  Measure,
  PivotRow
} from './pivotModel';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

import { PivotTableView } from './PivotTableView';
import { showSummary } from '../widgetSummary';
/**
 * Pivot table with aggregation in the database. How it works: the source SQL (a named page query or the
 * widget's own query) is used as a sub-query, around which the widget puts a GROUP BY over the configured
 * row and column dimensions.
 */

const SAMPLE = {
  rows: [
    { region: 'North', channel: 'Online', amount__sum: 128400, count__count: 812 },
    { region: 'North', channel: 'Store', amount__sum: 41200, count__count: 233 },
    { region: 'South', channel: 'Online', amount__sum: 96800, count__count: 640 },
    { region: 'South', channel: 'Store', amount__sum: 22300, count__count: 141 }
  ],
  rowFields: ['region'],
  colFields: ['channel'],
  measures: [
    { field: 'amount', agg: 'sum' as AggFn, label: 'Amount', format: 'compact' },
    { field: 'count', agg: 'count' as AggFn, label: 'Count', format: 'integer' }
  ]
};

const parseList = (raw: any): string[] => {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return raw
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
    }
  }
  return [];
};

const parseMeasures = (raw: any): Measure[] => {
  if (Array.isArray(raw)) return raw as Measure[];
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .map((m: any) => ({
            field: String(m.field || ''),
            agg: String(m.agg || 'sum').toLowerCase() as AggFn,
            label: m.label ? String(m.label) : undefined,
            format: m.format ? String(m.format) : undefined
          }))
          .filter(m => m.field && AGG_FNS.includes(m.agg));
      }
    } catch {
      return [];
    }
  }
  return [];
};

export const PivotComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};

  const rowFields = useMemo(() => parseList(props.rows), [props.rows]);
  const colFields = useMemo(() => parseList(props.cols), [props.cols]);
  const measures = useMemo(() => parseMeasures(props.measures), [props.measures]);
  const showSubtotals = props.showSubtotals !== 'false';
  const showRowTotals = props.showRowTotals !== 'false';
  const showColumnTotals = props.showColumnTotals !== 'false';
  const heat = props.heat === 'true';
  const limit = parseInt(String(props.limit || '5000'), 10);

  const [rowsData, setRowsData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  /** The measure shown in the view (switchable when there are several). */
  const [activeMeasure, setActiveMeasure] = useState<string>('');
  const lastSqlRef = useRef<string | null>(null);

  /** Source SQL: a named page query or the widget's own query. */
  const resolveSource = useCallback((): { sql: string; datasetId: string } | null => {
    const store = useAppBuilderStore.getState();
    const queryName = props.queryName;
    if (queryName && store.pageQueries?.[queryName]) {
      const def = store.pageQueries[queryName];
      // The pivot aggregates in SQL on the server; a data provider has no SQL to wrap.
      if (def.kind === 'provider') return null;
      return { sql: sqlFor(def.sql, (window as any).capiscoSelectedRow), datasetId: String(def.datasetId) };
    }
    const own = props.query;
    const datasetId = (component as any).dataset;
    if (own && datasetId) {
      return { sql: sqlFor(own, (window as any).capiscoSelectedRow), datasetId: String(datasetId) };
    }
    return null;
  }, [props.queryName, props.query, (component as any).dataset]);

  const load = useCallback(
    async (force?: boolean) => {
      if (editMode) return;
      const source = resolveSource();
      if (!source) {
        setError(t('widget.noDataSource', { defaultValue: 'No data source configured' }));
        setRowsData([]);
        return;
      }
      if (measures.length === 0) {
        setError(t('widget.pivot.noMeasure', { defaultValue: 'No measure configured' }));
        setRowsData([]);
        return;
      }

      let sql: string;
      try {
        sql = buildPivotSql({ rows: rowFields, cols: colFields, measures, sourceSql: source.sql, limit });
      } catch (e: any) {
        setError(e?.message || t('widget.pivot.configInvalid', { defaultValue: 'The pivot configuration is not valid' }));
        setRowsData([]);
        return;
      }

      if (!force && sql === lastSqlRef.current) return;
      lastSqlRef.current = sql;

      try {
        setLoading(true);
        setError(null);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${source.datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ query: sql })
        });
        if (!resp.ok) {
          throw new Error(t('widget.queryFailed', { defaultValue: 'The query failed (HTTP {{status}})', status: resp.status }));
        }
        const payload = await resp.json();
        const rows = Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.data) ? payload.data : [];
        setRowsData(rows);
        setTruncated(rows.length >= limit);
      } catch (e: any) {
        setError(e instanceof Error ? e.message : String(e));
        setRowsData([]);
      } finally {
        setLoading(false);
      }
    },
    [editMode, resolveSource, rowFields, colFields, measures, limit]
  );

  useEffect(() => {
    void load(true);
  }, [load]);

  // React to selection, filter and data changes
  useEffect(() => {
    const onChange = () => {
      void load(true);
    };
    document.addEventListener('row-selected', onChange);
    document.addEventListener('appbuilder-filters-changed', onChange);
    document.addEventListener('appbuilder-data-changed', onChange);
    return () => {
      document.removeEventListener('row-selected', onChange);
      document.removeEventListener('appbuilder-filters-changed', onChange);
      document.removeEventListener('appbuilder-data-changed', onChange);
    };
  }, [load]);

  const effective =
    editMode || rowsData.length === 0
      ? editMode
        ? SAMPLE
        : { rows: rowsData, rowFields, colFields, measures }
      : { rows: rowsData, rowFields, colFields, measures };

  const table = useMemo(
    () =>
      buildPivotTable(effective.rows, {
        rows: effective.rowFields,
        cols: effective.colFields,
        measures: effective.measures
      }),
    [effective.rows, effective.rowFields, effective.colFields, effective.measures]
  );

  const displayRows = useMemo(() => (showSubtotals ? withSubtotals(table, effective.rowFields) : table.rows), [table, effective.rowFields, showSubtotals]);

  const shownMeasures = useMemo(() => {
    if (!activeMeasure) return table.measures;
    return table.measures.filter(m => measureAlias(m) === activeMeasure);
  }, [table.measures, activeMeasure]);

  /** Bounds for the colouring: per measure, the maximum of the data cells. */
  const heatMax = useMemo(() => {
    const out: Record<string, number> = {};
    table.measures.forEach(m => {
      const alias = measureAlias(m);
      let max = 0;
      table.rows.forEach(r => {
        Object.values(r.cells).forEach(c => {
          const v = c.values[alias];
          if (v !== null && Math.abs(v) > max) max = Math.abs(v);
        });
      });
      out[alias] = max;
    });
    return out;
  }, [table]);

  const exportCsv = () => {
    const csv = pivotToCsv(table, effective.rowFields, displayRows);
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(component.content || 'pivot').replace(/[^\w-]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const title = resolveI18n(component.content, t);
  const subtitle = [
    effective.rowFields.length > 0 ? t('widget.pivot.rowsColon', { defaultValue: 'Rows: {{fields}}', fields: effective.rowFields.join(', ') }) : null,
    effective.colFields.length > 0 ? t('widget.pivot.columnsColon', { defaultValue: 'Columns: {{fields}}', fields: effective.colFields.join(', ') }) : null,
    t('widget.groupCount', { defaultValue: '{{n}} groups', n: table.rows.length })
  ]
    .filter(Boolean)
    .join(' · ');

  const colKeyList = table.colKeys.length > 0 ? table.colKeys.map(ck => rowKeyString(ck)) : [''];

  const renderValue = (row: PivotRow, colKey: string, m: Measure) => {
    const alias = measureAlias(m);
    const value = row.cells[colKey]?.values[alias] ?? null;
    const text = value === null ? '-' : applyFormat(value, m.format || 'decimal');
    if (!heat || value === null) {
      return <span style={tabularNums}>{text}</span>;
    }
    const max = heatMax[alias] || 0;
    const fill = sequentialStep(theme, max > 0 ? Math.abs(value) / max : 0);
    return (
      <span
        style={{
          display: 'inline-block',
          minWidth: '100%',
          padding: '2px 4px',
          borderRadius: 'var(--apb-radius-sm)',
          background: fill,
          color: inkOnFill(fill),
          ...tabularNums
        }}
      >
        {text}
      </span>
    );
  };

  return (
    <ChartFrame
      theme={theme}
      title={title || 'Pivot'}
      showSummary={showSummary(component.properties)}
      summary={subtitle}
      loading={loading}
      error={error}
      empty={!editMode && table.rows.length === 0 && !loading && !error}
      emptyText={t('widget.pivot.noDataForConfig', { defaultValue: 'No data for this configuration' })}
      truncatedNote={
        truncated
          ? t('widget.pivot.truncated', {
              defaultValue: 'Display limited to {{n}} aggregate rows - condense the grouping further',
              n: limit
            })
          : undefined
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 6 }}>
          {table.measures.length > 1 && (
            <select
              value={activeMeasure}
              onChange={e => setActiveMeasure(e.target.value)}
              style={{
                fontSize: '11px',
                padding: '3px 6px',
                borderRadius: 'var(--apb-radius-sm)',
                border: `1px solid ${theme.grid}`,
                background: theme.surface,
                color: theme.ink.primary,
                minHeight: MARKS.hitTarget
              }}
              title={t('widget.pivot.shownMeasure', { defaultValue: 'Measure shown' })}
            >
              <option value="">{t('widget.pivot.allMeasures', { defaultValue: 'all measures' })}</option>
              {table.measures.map(m => (
                <option key={measureAlias(m)} value={measureAlias(m)}>
                  {m.label || `${aggLabel(m.agg)} ${m.field}`}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => load(true)}
            title={t('widget.recalculate', { defaultValue: 'Recalculate' })}
            style={{
              marginLeft: 'auto',
              border: `1px solid ${theme.grid}`,
              background: 'transparent',
              color: theme.ink.secondary,
              borderRadius: 'var(--apb-radius-sm)',
              padding: '4px 6px',
              cursor: 'pointer',
              minHeight: MARKS.hitTarget
            }}
          >
            <RefreshCw size={13} />
          </button>
          <button
            onClick={exportCsv}
            title={t('widget.downloadCsv', { defaultValue: 'Download as CSV' })}
            style={{
              border: `1px solid ${theme.grid}`,
              background: 'transparent',
              color: theme.ink.secondary,
              borderRadius: 'var(--apb-radius-sm)',
              padding: '4px 6px',
              cursor: 'pointer',
              minHeight: MARKS.hitTarget
            }}
          >
            <Download size={13} />
          </button>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
          <PivotTableView
            table={table}
            displayRows={displayRows}
            shownMeasures={shownMeasures}
            colKeyList={colKeyList}
            renderValue={renderValue}
            effective={effective}
            theme={theme}
            t={t}
            showRowTotals={showRowTotals}
            showColumnTotals={showColumnTotals}
          />
        </div>

        {editMode && (
          <div style={{ fontSize: '11px', color: theme.ink.muted, paddingTop: 6 }}>
            {t('widget.pivot.sampleHint', { defaultValue: 'Sample data - in view mode the aggregation runs on the database (GROUP BY).' })}
          </div>
        )}
      </div>
    </ChartFrame>
  );
};

export default PivotComponent;
