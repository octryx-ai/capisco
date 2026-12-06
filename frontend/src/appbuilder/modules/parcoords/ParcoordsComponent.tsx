import { charsThatFit, shortenLabel } from '../vizkit/labelFit';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, useVizTheme, MARKS, seriesColor, formatNumber, axisTick, niceTicks, toNumber } from '../../viz';
import { pinnedColor } from '../vizkit/colors';
import { textMap } from '../vizkit/options';
import type { LegendEntry, TableColumn } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { showSummary } from '../widgetSummary';

/**
 * Parallel coordinates: several numeric columns as vertical axes, every data row a polyline across all of
 * them. Its own SVG: recharts knows no independently normalised vertical axes side by side.
 */

/** Opacity of the lines: lower when single-coloured, because it is all one tone. */
const OPACITY_MONO = 0.35;
const OPACITY_GROUPED = 0.55;

interface Line {
  values: number[];
  category: string | null;
}

/** Sample data in the editor: 12 records with four measures in two groups. */
const SAMPLE_DATA: any[] = [
  { group: 'Online', value: 0.82, amount: 1250, age_days: 12, count: 3 },
  { group: 'Online', value: 0.74, amount: 890, age_days: 34, count: 2 },
  { group: 'Online', value: 0.91, amount: 2100, age_days: 5, count: 4 },
  { group: 'Online', value: 0.66, amount: 640, age_days: 58, count: 1 },
  { group: 'Online', value: 0.78, amount: 1520, age_days: 21, count: 3 },
  { group: 'Online', value: 0.87, amount: 980, age_days: 9, count: 2 },
  { group: 'Retail', value: 0.42, amount: 18400, age_days: 92, count: 14 },
  { group: 'Retail', value: 0.55, amount: 9600, age_days: 61, count: 9 },
  { group: 'Retail', value: 0.38, amount: 24800, age_days: 118, count: 17 },
  { group: 'Retail', value: 0.61, amount: 7300, age_days: 45, count: 7 },
  { group: 'Retail', value: 0.49, amount: 15200, age_days: 84, count: 11 },
  { group: 'Retail', value: 0.35, amount: 30500, age_days: 132, count: 21 }
];

export const ParcoordsComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const otherLabel: string = t('widget.otherCategory', { defaultValue: 'Other' });
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};

  const dataLimit = Math.max(1, parseInt(props.dataLimit || '1000', 10) || 1000);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const valueFieldsRaw = props.valueFields || ['value', 'amount', 'age_days', 'count'].join(',');
  const colorField = props.colorField !== undefined ? props.colorField : 'group';

  // ---------------------------------------------------------------- Preparation
  const model = useMemo(() => {
    // Axis order = order of the comma-separated list
    const fields = valueFieldsRaw
      .split(',')
      .map((f: string) => f.trim())
      .filter((f: string) => f.length > 0);

    const lines: Line[] = [];
    const catOrder: string[] = [];
    const catSeen = new Set<string>();
    let skipped = 0;
    let capped = 0;

    rows.forEach(r => {
      if (!r || fields.length === 0) return;
      // Skip rows with non-numeric values in one of the fields
      const values: number[] = [];
      for (const f of fields) {
        const v = toNumber(r[f]);
        if (v === null) {
          skipped += 1;
          return;
        }
        values.push(v);
      }
      // Truncate on the page-query path too (the fetch limit does not apply there)
      if (lines.length >= dataLimit) {
        capped += 1;
        return;
      }
      let category: string | null = null;
      if (colorField) {
        category = String(r[colorField] ?? '-');
        if (!catSeen.has(category)) {
          catSeen.add(category);
          catOrder.push(category);
        }
      }
      lines.push({ values, category });
    });

    // Each axis is normalised on its own min/max, with niceTicks bounds
    const axes = fields.map((field: string, i: number) => {
      let lo = Infinity;
      let hi = -Infinity;
      lines.forEach(l => {
        const v = l.values[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      });
      if (!Number.isFinite(lo)) {
        lo = 0;
        hi = 1;
      }
      if (lo === hi) {
        lo -= 1;
        hi += 1;
      }
      const ticks = niceTicks(lo, hi);
      const dLo = Math.min(lo, ticks[0]);
      const dHi = Math.max(hi, ticks[ticks.length - 1]);
      return { field, lo: dLo, hi: dHi };
    });

    return { fields, lines, axes, catOrder, skipped, capped };
  }, [rows, valueFieldsRaw, colorField, dataLimit]);

  /**
   * Colour of a line: fixed slot by first appearance of the category; from the
   * ninth value on, "other" in de-emphasis. Without a colour field, the first
   * slot.
   */
  const colorMap = useMemo(() => textMap(props.colorMap), [props.colorMap]);
  const colorOf = useCallback(
    (category: string | null): string => {
      if (category === null) return seriesColor(theme, 0);
      const pinned = pinnedColor(theme, colorMap, category);
      if (pinned) return pinned;
      const idx = model.catOrder.indexOf(category);
      return idx >= 0 && idx < 8 ? seriesColor(theme, idx) : theme.deemphasis;
    },
    [model.catOrder, theme, colorMap]
  );

  // ---------------------------------------------------------------- Geometry
  const { ref: boxRef, size } = useBoxSize();

  const layout = useMemo(() => {
    const sideMargin = 34; // half a label width at the outer axes
    const top = 30; // field name plus maximum above the axis
    const bottom = 16; // minimum below the axis
    const plotW = Math.max(0, size.w - 2 * sideMargin);
    const plotH = Math.max(0, size.h - top - bottom);
    const n = model.fields.length;
    const xOf = (i: number) => (n > 1 ? sideMargin + (i * plotW) / (n - 1) : sideMargin + plotW / 2);
    // Derive the character budget for field names from the axis spacing
    const gapW = n > 1 ? plotW / (n - 1) : plotW;
    const maxChars = Math.max(4, charsThatFit(gapW - 6, MARKS.axisFontSize * 0.6));
    return { sideMargin, top, bottom, plotW, plotH, xOf, maxChars };
  }, [size, model.fields.length]);

  /** Map an axis value onto the y coordinate (top = maximum). */
  const yOf = useCallback(
    (axisIndex: number, value: number): number => {
      const axis = model.axes[axisIndex];
      const span = axis.hi - axis.lo || 1;
      return layout.top + layout.plotH - ((value - axis.lo) / span) * layout.plotH;
    },
    [model.axes, layout.top, layout.plotH]
  );

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(() => {
    if (!colorField) return [];
    const entries = model.catOrder.slice(0, 8).map(c => ({ label: c, color: colorOf(c) }));
    if (model.catOrder.length > 8) entries.push({ label: otherLabel, color: theme.deemphasis });
    return entries;
  }, [colorField, model.catOrder, colorOf, theme.deemphasis, otherLabel]);

  const subtitle = [
    t('widget.axisCount', { defaultValue: '{{n}} axes', n: model.fields.length }),
    t('widget.lineCount', { defaultValue: '{{n}} lines', n: formatNumber(model.lines.length) }),
    colorField ? t('widget.colourColon', { defaultValue: 'Colour: {{field}}', field: colorField }) : null
  ]
    .filter(Boolean)
    .join(' · ');

  const notes: string[] = [];
  if (model.capped > 0) {
    notes.push(
      t('widget.parcoords.capped', {
        defaultValue: 'Truncated: {{shown}} of {{all}} lines drawn (limit {{limit}}).',
        shown: formatNumber(model.lines.length),
        all: formatNumber(model.lines.length + model.capped),
        limit: formatNumber(dataLimit)
      })
    );
  }
  if (model.skipped > 0) {
    notes.push(
      t('widget.skippedNonNumericRows', {
        defaultValue: '{{n}} rows with non-numeric values were skipped.',
        n: formatNumber(model.skipped)
      })
    );
  }
  if (model.catOrder.length > 8) {
    notes.push(
      t('widget.parcoords.eightColours', {
        defaultValue: 'Only the first 8 {{field}} categories carry a colour of their own; {{n}} more as "{{other}}".',
        field: colorField,
        n: formatNumber(model.catOrder.length - 8),
        other: otherLabel
      })
    );
  }
  if (model.fields.some((f: string) => f.length > layout.maxChars)) {
    notes.push(
      t('widget.axisLabelsShortened', {
        defaultValue: 'Axis labels shortened (…); the full names are in the table.'
      })
    );
  }

  const tableColumns: TableColumn[] = [
    ...(colorField ? [{ key: '__cat', label: fieldLabel(colorField, t), align: 'left' as const }] : []),
    ...model.fields.map((f: string) => ({ key: f, label: fieldLabel(f, t), align: 'right' as const }))
  ];
  const tableRows = useMemo(
    () =>
      model.lines.map(l => {
        const row: Record<string, any> = {};
        if (colorField) row.__cat = l.category;
        model.fields.forEach((f: string, i: number) => {
          row[f] = l.values[i];
        });
        return row;
      }),
    [model.lines, model.fields, colorField]
  );

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: 8,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)'
      }}
    >
      <ChartFrame
        theme={theme}
        title={resolveI18n(component.content, t) || t('widget.parcoords.title', { defaultValue: 'Parallel coordinates' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        legend={legend}
        loading={loading}
        error={error}
        empty={(model.lines.length === 0 || model.fields.length < 2) && !loading}
        emptyText={
          model.fields.length < 2
            ? t('widget.parcoords.needTwoFields', { defaultValue: 'Name at least two numeric fields' })
            : t('widget.parcoords.noLines', { defaultValue: 'No lines' })
        }
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0 }}>
          {size.w > 0 && size.h > 0 && layout.plotH > 0 && model.fields.length >= 2 && (
            <svg width={size.w} height={size.h} style={{ display: 'block' }}>
              {/* Axes: hairlines with the field name on top and min/max at the ends */}
              {model.axes.map((axis: { field: string; lo: number; hi: number }, i: number) => {
                const x = layout.xOf(i);
                const anchor = i === 0 ? 'start' : i === model.axes.length - 1 ? 'end' : 'middle';
                const tx = i === 0 ? x - 4 : i === model.axes.length - 1 ? x + 4 : x;
                return (
                  <g key={`a-${axis.field}`}>
                    <line x1={x} x2={x} y1={layout.top} y2={layout.top + layout.plotH} stroke={theme.axis} strokeWidth={MARKS.gridWidth} />
                    <text x={tx} y={12} textAnchor={anchor} fontSize={MARKS.axisFontSize} fill={theme.ink.secondary}>
                      {shortenLabel(axis.field, layout.maxChars)}
                    </text>
                    <text x={tx} y={layout.top - 4} textAnchor={anchor} fontSize={9} fill={theme.ink.muted}>
                      {axisTick(axis.hi)}
                    </text>
                    <text x={tx} y={layout.top + layout.plotH + 11} textAnchor={anchor} fontSize={9} fill={theme.ink.muted}>
                      {axisTick(axis.lo)}
                    </text>
                  </g>
                );
              })}

              {/* Polylines: one per row, tooltip via title */}
              {model.lines.map((line, li) => {
                const d = line.values.map((v, i) => `${i === 0 ? 'M' : 'L'} ${layout.xOf(i)} ${yOf(i, v)}`).join(' ');
                const tip = model.fields
                  .map((f: string, i: number) => `${f}: ${formatNumber(line.values[i], Number.isInteger(line.values[i]) ? 0 : 2)}`)
                  .join(' · ');
                return (
                  <path key={li} d={d} fill="none" stroke={colorOf(line.category)} strokeWidth={1.5} opacity={colorField ? OPACITY_GROUPED : OPACITY_MONO}>
                    <title>{line.category !== null ? `${line.category} · ${tip}` : tip}</title>
                  </path>
                );
              })}
            </svg>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

/**
 * Observe the container size - the height includes the axis labels. The node reaches the state via a
 * callback ref: in the empty and error states ChartFrame renders no children, so the measuring container
 * only comes into existence later.
 */
const useBoxSize = () => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!node) return;
    const update = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return { ref: setNode, size };
};

/**
 * Data path: a named page query takes precedence, otherwise dataset + own SQL.
 * Reacts to row selection, filter changes and data changes.
 */
const useWidgetRows = (component: any, editMode: boolean, sample: any[]) => {
  const { t } = useTranslation();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);
  const pageQuery = usePageQuery(component.properties?.queryName);

  const load = useCallback(
    async (force?: boolean) => {
      if (pageQuery.exists) {
        setError(null);
        return;
      }
      const datasetId = component.dataset;
      const query = component.properties?.query;
      if (!datasetId || !query) {
        setRows([]);
        setError(editMode ? null : t('widget.noDataSource', { defaultValue: 'No data source configured' }));
        return;
      }
      const listenSource = component.properties?.listenTo || 'capiscoSelectedRow';
      const selectedRow = (window as any)[listenSource] || null;
      const resolved = sqlFor(query, selectedRow);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setLoading(true);
        setError(null);
        const limit = parseInt(component.properties?.dataLimit || '1000', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 1000 : limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setError(t('widget.loadFailed', { defaultValue: 'The data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [pageQuery.exists, component.dataset, component.properties?.query, component.properties?.dataLimit, component.properties?.listenTo, editMode]
  );

  useEffect(() => {
    void load(true);
  }, [load]);

  useEffect(() => {
    const onSelection = () => void load(false);
    const onRefresh = () => void load(true);
    document.addEventListener('row-selected', onSelection);
    document.addEventListener('appbuilder-filters-changed', onRefresh);
    document.addEventListener('appbuilder-data-changed', onRefresh);
    return () => {
      document.removeEventListener('row-selected', onSelection);
      document.removeEventListener('appbuilder-filters-changed', onRefresh);
      document.removeEventListener('appbuilder-data-changed', onRefresh);
    };
  }, [load]);

  const source = pageQuery.exists ? pageQuery.data : rows;
  const effective = source.length > 0 ? source : editMode ? sample : [];
  return {
    rows: effective,
    loading: loading || pageQuery.loading,
    error: pageQuery.exists ? pageQuery.error : error
  };
};

export default ParcoordsComponent;
