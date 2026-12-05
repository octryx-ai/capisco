import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { Counts, ZERO_COUNTS, confusionMetrics, countAtThreshold, isPositiveLabel } from '../../viz/stats';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle } from '../../viz/ChartFrame';
import type { TableColumn } from '../../viz/ChartFrame';
import { useVizTheme } from '../../viz/useVizTheme';
import { MARKS, inkOnFill, sequentialStep } from '../../viz/theme';
import { formatNumber, formatPercent, tabularNums, toNumber } from '../../viz/format';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { showSummary } from '../widgetSummary';

/**
 * Confusion matrix at a threshold, either from raw data (labelField with positiveValue, scoreField, threshold: positive
 * when score >= threshold) or pre-computed. Pre-computed reads tpField/fpField/fnField/tnField from the first row, with
 * the threshold inside the query.
 */

const num = (raw: any, fallback: number): number => {
  const n = toNumber(raw);
  return n === null ? fallback : n;
};

/** Deterministic sample data for editor mode. */
const SAMPLE_ROWS = (() => {
  let seed = 7654321;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const rows: any[] = [];
  for (let i = 0; i < 800; i++) {
    const positive = rnd() < 0.12;
    const a = rnd();
    rows.push({ label: positive ? 1 : 0, score: Number((positive ? 0.42 + a * 0.58 : a * 0.68).toFixed(4)) });
  }
  return rows;
})();

export const ConfusionComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const p = component.properties || {};

  const limit = (() => {
    const n = parseInt(p.dataLimit || '20000', 10);
    return Number.isNaN(n) || n <= 0 ? 20000 : n;
  })();

  // Path 1: named page query
  const queryName: string = p.queryName || '';
  const pageQuery = usePageQuery(queryName);
  const useNamed = !!queryName && pageQuery.exists;

  // Path 2: its own dataset + SQL
  const datasetId = component.dataset;
  const ownQuery: string = p.query || '';
  const [ownRows, setOwnRows] = useState<any[]>([]);
  const [ownLoading, setOwnLoading] = useState(false);
  const [ownError, setOwnError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(
    async (force?: boolean) => {
      if (useNamed || !datasetId || !ownQuery) return;
      const listenSource = p.listenTo || 'capiscoSelectedRow';
      const resolved = sqlFor(ownQuery, (window as any)[listenSource] || null);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setOwnLoading(true);
        setOwnError(null);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true) },
          body: JSON.stringify({ query: resolved, limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setOwnRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setOwnError(
          t('widget.matrixLoadFailed', { defaultValue: 'The matrix data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err))
        );
        setOwnRows([]);
      } finally {
        setOwnLoading(false);
      }
    },
    [useNamed, datasetId, ownQuery, limit, p.listenTo]
  );

  useEffect(() => {
    loadOwn(true);
  }, [loadOwn]);

  useEffect(() => {
    if (useNamed || !datasetId || !ownQuery) return;
    const soft = () => loadOwn(false);
    const hard = () => loadOwn(true);
    document.addEventListener('row-selected', soft);
    document.addEventListener('appbuilder-filters-changed', hard);
    document.addEventListener('appbuilder-data-changed', hard);
    return () => {
      document.removeEventListener('row-selected', soft);
      document.removeEventListener('appbuilder-filters-changed', hard);
      document.removeEventListener('appbuilder-data-changed', hard);
    };
  }, [useNamed, datasetId, ownQuery, loadOwn]);

  const sourceRows: any[] = useNamed ? pageQuery.data : ownRows;
  const isSample = sourceRows.length === 0 && editMode;
  const rows = isSample ? SAMPLE_ROWS : sourceRows;

  const labelField = isSample ? 'label' : p.labelField || '';
  const scoreField = isSample ? 'score' : p.scoreField || '';
  const positiveValue = p.positiveValue !== undefined && p.positiveValue !== '' ? String(p.positiveValue) : '1';
  const tpField = isSample ? '' : p.tpField || '';
  const fpField = isSample ? '' : p.fpField || '';
  const fnField = isSample ? '' : p.fnField || '';
  const tnField = isSample ? '' : p.tnField || '';
  const precomputed = !!tpField && !!fpField && !!fnField && !!tnField;

  // Threshold: the property is the starting value, adjustable in the widget
  // when that is allowed
  const allowThresholdChange = p.allowThresholdChange === true || p.allowThresholdChange === 'true';
  const thresholdMin = num(p.thresholdMin, 0);
  const thresholdMax = num(p.thresholdMax, 1);
  const thresholdStep = (() => {
    const n = toNumber(p.thresholdStep);
    if (n !== null && n > 0) return n;
    const span = thresholdMax - thresholdMin;
    return span > 0 ? span / 100 : 0.01;
  })();
  const configuredThreshold = num(p.threshold, 0.5);
  const [threshold, setThreshold] = useState<number>(configuredThreshold);
  useEffect(() => {
    setThreshold(configuredThreshold);
  }, [configuredThreshold]);

  /** Publish a threshold change - as the input widgets do. */
  const publishThreshold = useCallback(
    (value: number) => {
      const stateName: string | undefined = p.stateName || undefined;
      const w = window as any;
      w.appBuilderInputs = { ...(w.appBuilderInputs || {}), [component.id]: value };
      w.appBuilderActionInputs = { ...(w.appBuilderActionInputs || {}), [component.id]: value };
      if (stateName) {
        w.appBuilderInputs[stateName] = value;
        w.appBuilderActionInputs[stateName] = value;
      }
      document.dispatchEvent(
        new CustomEvent('appbuilder-input-changed', {
          detail: { componentId: component.id, name: stateName || component.id, value }
        })
      );
    },
    [component.id, p.stateName]
  );

  const counts: Counts = useMemo(() => {
    if (precomputed) {
      const row = rows.length > 0 ? rows[0] : null;
      if (!row) return ZERO_COUNTS;
      return {
        tp: num(row[tpField], 0),
        fp: num(row[fpField], 0),
        fn: num(row[fnField], 0),
        tn: num(row[tnField], 0)
      };
    }
    if (!labelField || !scoreField) return ZERO_COUNTS;
    // Counts and metrics come from viz/stats - tested individually there
    return countAtThreshold(
      rows.map((r: any) => ({
        score: toNumber(r?.[scoreField]),
        positive: isPositiveLabel(r?.[labelField], positiveValue)
      })),
      threshold
    );
  }, [precomputed, rows, tpField, fpField, fnField, tnField, labelField, scoreField, positiveValue, threshold]);

  const total = counts.tp + counts.fp + counts.fn + counts.tn;
  const share = (v: number) => (total > 0 ? v / total : 0);

  const metrics = useMemo(() => confusionMetrics(counts), [counts]);

  // Cells in a fixed order: row = actual, column = predicted
  const cells = useMemo(
    () => [
      { key: 'tp', label: t('widget.confusion.truePositive', { defaultValue: 'True positive' }), short: 'TP', value: counts.tp, row: 0, col: 0 },
      { key: 'fn', label: t('widget.confusion.falseNegative', { defaultValue: 'False negative' }), short: 'FN', value: counts.fn, row: 0, col: 1 },
      { key: 'fp', label: t('widget.confusion.falsePositive', { defaultValue: 'False positive' }), short: 'FP', value: counts.fp, row: 1, col: 0 },
      { key: 'tn', label: t('widget.confusion.trueNegative', { defaultValue: 'True negative' }), short: 'TN', value: counts.tn, row: 1, col: 1 }
    ],
    [counts, t]
  );

  // Our own tooltip (no recharts here) - the hit area is the whole cell
  const [hover, setHover] = useState<{ x: number; y: number; key: string } | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const onCellMove = (key: string) => (e: React.MouseEvent) => {
    const box = gridRef.current?.getBoundingClientRect();
    if (!box) return;
    setHover({ x: e.clientX - box.left, y: e.clientY - box.top, key });
  };
  const hoveredCell = hover ? cells.find(c => c.key === hover.key) : null;

  const tableColumns: TableColumn[] = [
    { key: 'name', label: t('widget.measure', { defaultValue: 'Measure' }), align: 'left' },
    { key: 'count', label: t('widget.count', { defaultValue: 'Count' }), format: 'integer' },
    { key: 'share', label: t('widget.share', { defaultValue: 'Share' }), format: 'percent' }
  ];
  const tableRows = useMemo(
    () => [
      ...cells.map(c => ({ name: `${c.label} (${c.short})`, count: c.value, share: share(c.value) })),
      { name: t('widget.total', { defaultValue: 'Total' }), count: total, share: total > 0 ? 1 : 0 },
      { name: t('widget.confusion.precision', { defaultValue: 'Precision' }), count: null, share: metrics.precision },
      { name: t('widget.confusion.recallSensitivity', { defaultValue: 'Recall / sensitivity' }), count: null, share: metrics.recall },
      { name: t('widget.confusion.specificity', { defaultValue: 'Specificity' }), count: null, share: metrics.specificity },
      { name: 'F1', count: null, share: metrics.f1 },
      { name: t('widget.confusion.accuracy', { defaultValue: 'Accuracy' }), count: null, share: metrics.accuracy }
    ],
    [cells, total, metrics, t]
  );

  const loading = useNamed ? pageQuery.loading : ownLoading;
  const error = useNamed ? pageQuery.error : ownError;
  const configured = precomputed || (!!labelField && !!scoreField);
  const empty = !configured || total === 0;
  const emptyText = !configured
    ? t('widget.confusion.fieldsMissing', {
        defaultValue: 'Fields missing: labelField + scoreField (raw data) or tpField/fpField/fnField/tnField (precomputed).'
      })
    : t('widget.noData', { defaultValue: 'No data' });

  const notes: string[] = [];
  if (!precomputed && !isSample && rows.length >= limit) {
    notes.push(t('widget.cutAtRows', { defaultValue: 'Data cut at {{n}} rows (limit)', n: formatNumber(limit, 0) }));
  }
  if (isSample) notes.push(t('widget.sampleData', { defaultValue: 'Sample data (editor mode)' }));

  const subtitle = [
    precomputed
      ? t('widget.precomputed', { defaultValue: 'precomputed' })
      : t('widget.threshold', { defaultValue: 'Threshold {{value}}', value: formatNumber(threshold, 3) }),
    total > 0 ? t('widget.caseCount', { defaultValue: '{{n}} records', n: formatNumber(total, 0) }) : ''
  ]
    .filter(Boolean)
    .join(' · ');

  const headStyle: React.CSSProperties = {
    fontSize: '11px',
    color: theme.ink.secondary,
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center'
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: 260,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        padding: 8
      }}
    >
      <ChartFrame
        theme={theme}
        title={resolveI18n(component.content, t) || t('widget.confusion.title', { defaultValue: 'Confusion matrix' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle || undefined}
        loading={loading}
        error={error}
        empty={empty}
        emptyText={emptyText}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' · ') : undefined}
      >
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, gap: 8 }}>
          {/* 2x2 grid with header row/column; the height includes the labels */}
          <div
            ref={gridRef}
            style={{
              position: 'relative',
              flex: 1,
              minHeight: 140,
              display: 'grid',
              gridTemplateColumns: '86px 1fr 1fr',
              gridTemplateRows: '20px 1fr 1fr',
              gap: MARKS.surfaceGap
            }}
            onMouseLeave={() => setHover(null)}
          >
            <div />
            <div style={headStyle}>{t('widget.confusion.predictedPositive', { defaultValue: 'Predicted positive' })}</div>
            <div style={headStyle}>{t('widget.confusion.predictedNegative', { defaultValue: 'Predicted negative' })}</div>

            {[0, 1].map(rowIdx => (
              <React.Fragment key={rowIdx}>
                <div style={{ ...headStyle, justifyContent: 'flex-end', paddingRight: 6 }}>
                  {rowIdx === 0
                    ? t('widget.confusion.actualPositive', { defaultValue: 'Actual positive' })
                    : t('widget.confusion.actualNegative', { defaultValue: 'Actual negative' })}
                </div>
                {[0, 1].map(colIdx => {
                  const cell = cells.find(c => c.row === rowIdx && c.col === colIdx)!;
                  const s = share(cell.value);
                  // Sequential: ONE hue, step by share of the total volume
                  const fill = sequentialStep(theme, s);
                  const ink = inkOnFill(fill);
                  return (
                    <div
                      key={cell.key}
                      onMouseMove={onCellMove(cell.key)}
                      title={`${cell.label}: ${formatNumber(cell.value, 0)} (${formatPercent(s, 1)})`}
                      style={{
                        background: fill,
                        borderRadius: MARKS.barRadius,
                        minHeight: MARKS.hitTarget * 2,
                        padding: '6px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: 2,
                        cursor: 'default'
                      }}
                    >
                      {/* The label lies INSIDE the fill -> inkOnFill */}
                      <span style={{ fontSize: '11px', color: ink, opacity: 0.85 }}>
                        {cell.label} ({cell.short})
                      </span>
                      <span style={{ fontSize: '18px', fontWeight: 600, color: ink, lineHeight: 1.1 }}>{formatNumber(cell.value, 0)}</span>
                      <span style={{ fontSize: '11px', color: ink, opacity: 0.85, ...tabularNums }}>{formatPercent(s, 1)}</span>
                    </div>
                  );
                })}
              </React.Fragment>
            ))}

            {hover && hoveredCell && (
              <div
                style={{
                  ...tooltipStyle(theme),
                  position: 'absolute',
                  left: Math.min(hover.x + 12, 999),
                  top: Math.max(hover.y - 8, 0),
                  pointerEvents: 'none',
                  zIndex: 2,
                  whiteSpace: 'nowrap'
                }}
              >
                <div style={{ fontWeight: 600 }}>
                  {hoveredCell.label} ({hoveredCell.short})
                </div>
                <div style={{ color: theme.ink.secondary }}>
                  {t('widget.count', { defaultValue: 'Count' })}
                  <span style={{ color: theme.ink.primary, ...tabularNums }}>{formatNumber(hoveredCell.value, 0)}</span>
                </div>
                <div style={{ color: theme.ink.secondary }}>
                  {t('widget.share', { defaultValue: 'Share' })}
                  <span style={{ color: theme.ink.primary, ...tabularNums }}>{formatPercent(share(hoveredCell.value), 1)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Key figure row - text in ink tokens, never in fill colour */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, paddingTop: 2, borderTop: `1px solid ${theme.grid}` }}>
            {[
              { label: t('widget.confusion.precision', { defaultValue: 'Precision' }), value: metrics.precision },
              { label: t('widget.confusion.recall', { defaultValue: 'Recall' }), value: metrics.recall },
              { label: t('widget.confusion.specificity', { defaultValue: 'Specificity' }), value: metrics.specificity },
              { label: 'F1', value: metrics.f1 },
              { label: t('widget.confusion.accuracy', { defaultValue: 'Accuracy' }), value: metrics.accuracy }
            ].map(m => (
              <div key={m.label} style={{ display: 'flex', flexDirection: 'column', minWidth: 66, paddingTop: 4 }}>
                <span style={{ fontSize: '11px', color: theme.ink.secondary }}>{m.label}</span>
                <span style={{ fontSize: '14px', fontWeight: 600, color: theme.ink.primary, ...tabularNums }}>
                  {m.value === null ? '-' : formatPercent(m.value, 1)}
                </span>
              </div>
            ))}
          </div>

          {allowThresholdChange && !precomputed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: MARKS.hitTarget }}>
              <span style={{ fontSize: '11px', color: theme.ink.secondary, whiteSpace: 'nowrap' }}>
                {t('widget.thresholdColumn', { defaultValue: 'Threshold' })}
              </span>
              <input
                type="range"
                min={thresholdMin}
                max={thresholdMax}
                step={thresholdStep}
                value={threshold}
                onChange={e => {
                  const next = Number(e.target.value);
                  setThreshold(next);
                  publishThreshold(next);
                }}
                style={{ flex: 1, minWidth: 80, accentColor: sequentialStep(theme, 0.7) }}
              />
              <span style={{ fontSize: '12px', fontWeight: 600, color: theme.ink.primary, ...tabularNums }}>{formatNumber(threshold, 3)}</span>
            </div>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

export default ConfusionComponent;
