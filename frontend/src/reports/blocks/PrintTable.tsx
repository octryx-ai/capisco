import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContainerComponent } from '../../appbuilder/types';
import { usePageQuery } from '../../appbuilder/hooks/usePageData';
import { resolveI18n } from '../../appbuilder/utils/textResolve';
import { resolveBindingString, useBindingContext } from '../../appbuilder/utils/binding';
import { useMeasureSink, layoutHeight } from '../print/measure';
import { dateLocale } from '../../utils/intlLocale';

/**
 * A table (aggrid reading a page query) as print table: every row of the query, the column header repeated on each
 * page piece, broken only between rows. Columns, titles, order and alignment come from the grid's columnConfigs
 * (else from the answer); a chart query's answer brings its labels.
 */

export const MAX_PRINT_ROWS = 5000;

export interface PrintColumn {
  field: string;
  title: string;
  align: 'left' | 'right' | 'center';
  decimals?: number;
  numeric: boolean;
}

const parseConfigs = (raw: unknown): Record<string, any> => {
  if (raw && typeof raw === 'object') return raw as Record<string, any>;
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

/** The visible columns, in configured order. */
export const printColumns = (
  properties: Record<string, any> | undefined,
  rows: any[],
  answerColumns?: { name: string; label?: string; role?: string; format?: string }[]
): PrintColumn[] => {
  const configs = parseConfigs(properties?.columnConfigs);
  const fromData = rows.length > 0 && rows[0] && typeof rows[0] === 'object' ? Object.keys(rows[0]) : [];
  const fromAnswer = (answerColumns || []).map(c => c.name);
  const configured = Object.keys(configs);
  const order =
    configured.length > 0 ? [...configured, ...fromData.filter(f => !configured.includes(f) && !configs[f])] : fromAnswer.length ? fromAnswer : fromData;
  return order
    .filter(field => !configs[field]?.hidden)
    .filter(field => fromData.length === 0 || fromData.includes(field) || !!configs[field])
    .map(field => {
      const cfg = configs[field] || {};
      const answer = (answerColumns || []).find(c => c.name === field);
      const sample = rows.find(r => r && r[field] !== null && r[field] !== undefined)?.[field];
      const numeric = typeof sample === 'number' || answer?.role === 'metric' || ['number', 'currency'].includes(String(cfg.dataType || ''));
      const align = (['left', 'right', 'center'].includes(cfg.align) ? cfg.align : numeric ? 'right' : 'left') as PrintColumn['align'];
      const decimals = Number.isFinite(Number(cfg.decimals)) && cfg.decimals !== '' && cfg.decimals !== undefined ? Number(cfg.decimals) : undefined;
      return { field, title: String(cfg.title || answer?.label || field), align, decimals, numeric };
    });
};

export const formatCell = (value: unknown, column: PrintColumn, locale: string): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Intl.NumberFormat(
      locale,
      column.decimals !== undefined ? { minimumFractionDigits: column.decimals, maximumFractionDigits: column.decimals } : { maximumFractionDigits: 2 }
    ).format(value);
  }
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

interface Props {
  component: ContainerComponent;
  measureKey: string;
  rows?: [number, number];
  header?: boolean;
  caption?: boolean;
}

export const PrintTable: React.FC<Props> = ({ component, measureKey, rows: range, header = true, caption = true }) => {
  const { t, i18n } = useTranslation();
  const sink = useMeasureSink();
  const queryName = String(component.properties?.queryName || '');
  const query = usePageQuery(queryName);
  const data = useMemo(() => query.data.slice(0, MAX_PRINT_ROWS), [query.data]);
  const columns = useMemo(() => printColumns(component.properties, data, query.chart?.columns as any), [component.properties, data, query.chart]);
  const [from, to] = range || [0, data.length];
  const shown = data.slice(from, to);
  const bindings = useBindingContext();
  const typed = resolveI18n(component.content, t);
  const title = typed.includes('{{') ? String(resolveBindingString(typed, bindings) ?? '') : typed;
  const locale = dateLocale(i18n?.language);
  const tableRef = useRef<HTMLTableElement>(null);

  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!sink || !table) return undefined;
    const report = () => {
      const measured: Record<number, number> = {};
      table.querySelectorAll<HTMLTableRowElement>('tbody tr[data-row]').forEach(tr => {
        measured[Number(tr.dataset.row)] = layoutHeight(tr);
      });
      const cap = table.querySelector('caption') as HTMLElement | null;
      const head = table.querySelector('thead') as HTMLElement | null;
      sink.table(measureKey, {
        count: query.loading && data.length === 0 ? undefined : data.length,
        total: layoutHeight(table),
        ...(cap ? { caption: layoutHeight(cap) } : {}),
        ...(head ? { header: layoutHeight(head) } : {}),
        rows: measured
      });
    };
    report();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report);
    observer?.observe(table);
    return () => observer?.disconnect();
  }, [sink, measureKey, from, to, data.length, query.loading, columns.length, header, caption]);

  if (!queryName) return <div className="rp-unknown">{t('reports.table.noQuery', { defaultValue: 'Choose the page query this table reads.' })}</div>;

  return (
    <table className="rp-table" ref={tableRef}>
      {caption && title ? <caption>{title}</caption> : null}
      {header && (
        <thead>
          <tr>
            {columns.map(c => (
              <th key={c.field} style={{ textAlign: c.align }}>
                {c.title}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {shown.map((row, i) => (
          <tr key={from + i} data-row={from + i}>
            {columns.map(c => (
              <td key={c.field} className={c.numeric ? 'rp-num' : undefined} style={{ textAlign: c.align }}>
                {formatCell(row?.[c.field], c, locale)}
              </td>
            ))}
          </tr>
        ))}
        {data.length === 0 && !query.loading && (
          <tr>
            <td className="rp-table__empty" colSpan={Math.max(1, columns.length)}>
              {t('reports.table.empty', { defaultValue: 'No rows for this period.' })}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
};
