import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceDot } from 'recharts';
import { ComponentRenderProps } from '../registry';
import { EMPTY_ROC, RocCurve, rocFromPoints, rocFromRaw, thinRocPoints, youdenOptimum } from '../../viz/stats';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle } from '../../viz/ChartFrame';
import type { LegendEntry, TableColumn } from '../../viz/ChartFrame';
import { useVizTheme } from '../../viz/useVizTheme';
import { MARKS, seriesColor, VizTheme } from '../../viz/theme';
import { formatNumber, formatPercent, niceTicks, toNumber, tabularNums } from '../../viz/format';
import { serverError } from '../../utils/serverError';
import { ObservedRocChart } from './ObservedRocChart';
import { YAxisTitle } from './axisTitle';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { showSummary } from '../widgetSummary';

/**
 * ROC curve with AUC, either pre-computed (fprField / tprField, optionally thresholdField; only sorted and drawn) or
 * from raw data. Raw data uses labelField (0/1 or positiveValue) and scoreField, with TPR/FPR computed by descending
 * score and ties as one step.
 */

/** Deterministic sample data for editor mode. */
const SAMPLE_ROWS = (() => {
  let seed = 20260730;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const rows: any[] = [];
  for (let i = 0; i < 600; i++) {
    const positive = rnd() < 0.18;
    const a = rnd();
    const b = rnd();
    rows.push({
      label: positive ? 1 : 0,
      score: Number((positive ? 0.4 + a * 0.6 : a * 0.72).toFixed(4)),
      score_b: Number((positive ? 0.3 + b * 0.7 : b * 0.8).toFixed(4))
    });
  }
  return rows;
})();

const RocTooltip: React.FC<any> = ({ active, payload, theme, mainLabel, compareLabel }) => {
  const { t } = useTranslation();
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const lines: { label: string; value: string; color?: string }[] = [];
  if (row.tpr !== null && row.tpr !== undefined) {
    lines.push({ label: mainLabel, value: formatPercent(row.tpr, 1), color: payload.find((p: any) => p.dataKey === 'tpr')?.stroke });
  }
  if (row.tprB !== null && row.tprB !== undefined) {
    lines.push({ label: compareLabel, value: formatPercent(row.tprB, 1), color: payload.find((p: any) => p.dataKey === 'tprB')?.stroke });
  }
  return (
    <div style={tooltipStyle(theme as VizTheme)}>
      <div style={{ color: (theme as VizTheme).ink.secondary, marginBottom: 2 }}>
        FPR <span style={tabularNums}>{formatPercent(row.fpr, 1)}</span>
      </div>
      {lines.map(l => (
        <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 'var(--apb-radius-sm)', background: l.color || (theme as VizTheme).ink.muted }} />
          <span style={{ color: (theme as VizTheme).ink.secondary }}>TPR {l.label}</span>
          <span style={{ marginLeft: 'auto', ...tabularNums }}>{l.value}</span>
        </div>
      ))}
      {row.threshold !== null && row.threshold !== undefined && (
        <div style={{ color: (theme as VizTheme).ink.secondary, marginTop: 2 }}>
          {t('widget.thresholdColumn', { defaultValue: 'Threshold' })} <span style={tabularNums}>{formatNumber(row.threshold, 3)}</span>
        </div>
      )}
    </div>
  );
};

export const RocComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const p = component.properties || {};
  const observed = p.curveMode === 'observed';

  const limit = (() => {
    const n = parseInt(p.dataLimit || '20000', 10);
    return Number.isNaN(n) || n <= 0 ? 20000 : n;
  })();
  const maxPoints = (() => {
    const n = parseInt(p.maxPoints || '200', 10);
    return Number.isNaN(n) || n < 2 ? 200 : n;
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
        setOwnError(t('widget.rocLoadFailed', { defaultValue: 'The ROC data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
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
  const isSample = !observed && sourceRows.length === 0 && editMode;
  const rows = isSample ? SAMPLE_ROWS : sourceRows;

  // Field names; in sample mode the fields of the sample data
  const fprField = isSample ? '' : p.fprField || '';
  const tprField = isSample ? '' : p.tprField || '';
  const thresholdField = isSample ? '' : p.thresholdField || '';
  const labelField = isSample ? 'label' : p.labelField || '';
  const scoreField = isSample ? 'score' : p.scoreField || '';
  const compareScoreField = isSample ? (p.compareScoreField ? 'score_b' : '') : p.compareScoreField || '';
  const positiveValue = p.positiveValue !== undefined && p.positiveValue !== '' ? String(p.positiveValue) : '1';

  const precomputed = !!fprField && !!tprField;

  /** Build raw pairs for a score field name. */
  const pairsFor = useCallback(
    (field: string) => {
      const pairs: { score: number; positive: boolean }[] = [];
      rows.forEach(r => {
        const score = toNumber(r?.[field]);
        if (score === null) return;
        const raw = r?.[labelField];
        if (raw === null || raw === undefined) return;
        const positive =
          String(raw) === positiveValue ||
          (raw === true && positiveValue === 'true') ||
          (toNumber(raw) !== null && toNumber(positiveValue) !== null && toNumber(raw) === toNumber(positiveValue));
        pairs.push({ score, positive });
      });
      return pairs;
    },
    [rows, labelField, positiveValue]
  );

  const main: RocCurve = useMemo(() => {
    if (observed) return EMPTY_ROC;
    if (precomputed)
      return rocFromPoints(
        rows.map((r: any) => ({
          fpr: toNumber(r?.[fprField]),
          tpr: toNumber(r?.[tprField]),
          threshold: thresholdField ? toNumber(r?.[thresholdField]) : null
        }))
      );
    if (!labelField || !scoreField) return EMPTY_ROC;
    return rocFromRaw(pairsFor(scoreField));
  }, [observed, precomputed, rows, fprField, tprField, thresholdField, labelField, scoreField, pairsFor]);

  const compare: RocCurve = useMemo(() => {
    if (observed || precomputed || !compareScoreField || !labelField) return EMPTY_ROC;
    return rocFromRaw(pairsFor(compareScoreField));
  }, [observed, precomputed, compareScoreField, labelField, pairsFor]);

  const hasCompare = compare.points.length > 1;

  const mainThin = useMemo(() => thinRocPoints(main.points, maxPoints), [main.points, maxPoints]);
  const compareThin = useMemo(() => thinRocPoints(compare.points, maxPoints), [compare.points, maxPoints]);

  /**
   * One shared data set instead of two axes/data sources: both curves lie on
   * the same FPR scale, missing support points are null and are joined through
   * with connectNulls. "random" is the chance diagonal.
   */
  const chartData = useMemo(() => {
    const byFpr = new Map<number, any>();
    const touch = (fpr: number) => {
      const key = Number(fpr.toFixed(6));
      if (!byFpr.has(key)) byFpr.set(key, { fpr: key, tpr: null, tprB: null, threshold: null, random: key });
      return byFpr.get(key);
    };
    touch(0);
    touch(1);
    mainThin.forEach(pt => {
      const row = touch(pt.fpr);
      row.tpr = pt.tpr;
      if (pt.threshold !== null) row.threshold = pt.threshold;
    });
    compareThin.forEach(pt => {
      const row = touch(pt.fpr);
      row.tprB = pt.tpr;
    });
    // Pin the curves' end points so that the line runs all the way to (1,1)
    if (mainThin.length > 0) {
      touch(0).tpr = touch(0).tpr ?? 0;
      touch(1).tpr = touch(1).tpr ?? 1;
    }
    if (compareThin.length > 0) {
      touch(0).tprB = touch(0).tprB ?? 0;
      touch(1).tprB = touch(1).tprB ?? 1;
    }
    return Array.from(byFpr.values()).sort((a, b) => a.fpr - b.fpr);
  }, [mainThin, compareThin]);

  /** Best point (Youden J) - the only direct label in the chart. */
  const best = useMemo(() => youdenOptimum(main.points), [main.points]);

  const colorMain = seriesColor(theme, 0);
  const colorCompare = seriesColor(theme, 1);
  const mainLabel =
    resolveI18n(p.seriesLabel, t) ||
    (precomputed
      ? t('widget.receiverOperatingCurve.curve', { defaultValue: 'Curve' })
      : scoreField || t('widget.receiverOperatingCurve.model', { defaultValue: 'Model' }));
  const compareLabel = resolveI18n(p.compareLabel, t) || compareScoreField || t('widget.receiverOperatingCurve.comparison', { defaultValue: 'Comparison' });

  const legend: LegendEntry[] = useMemo(() => {
    const entries: LegendEntry[] = [
      {
        label: mainLabel,
        color: colorMain,
        value: Number.isFinite(main.auc) ? `AUC ${formatNumber(main.auc, 3)}` : undefined
      }
    ];
    if (hasCompare) {
      entries.push({
        label: compareLabel,
        color: colorCompare,
        value: Number.isFinite(compare.auc) ? `AUC ${formatNumber(compare.auc, 3)}` : undefined
      });
    }
    entries.push({
      label: t('widget.receiverOperatingCurve.chance', { defaultValue: 'Chance (AUC {{auc}})', auc: formatNumber(0.5, 3) }),
      color: theme.ink.muted
    });
    return entries;
  }, [mainLabel, colorMain, main.auc, hasCompare, compareLabel, colorCompare, compare.auc, theme.ink.muted, t]);

  const tableColumns: TableColumn[] = useMemo(() => {
    const cols: TableColumn[] = [
      { key: 'fpr', label: 'FPR', format: 'percent', align: 'left' },
      { key: 'tpr', label: `TPR ${mainLabel}`, format: 'percent' }
    ];
    if (hasCompare) cols.push({ key: 'tprB', label: `TPR ${compareLabel}`, format: 'percent' });
    cols.push({ key: 'threshold', label: t('widget.thresholdColumn', { defaultValue: 'Threshold' }), format: 'decimal' });
    return cols;
  }, [mainLabel, compareLabel, hasCompare, t]);

  const tableRows = useMemo(() => chartData.map(r => ({ fpr: r.fpr, tpr: r.tpr, tprB: r.tprB, threshold: r.threshold })), [chartData]);

  const loading = useNamed ? pageQuery.loading : ownLoading;
  const error = useNamed ? pageQuery.error : ownError;
  if (observed)
    return (
      <ObservedRocChart
        rows={sourceRows}
        p={p}
        theme={theme}
        title={resolveI18n(component.content, t) || t('widget.receiverOperatingCurve.title', { defaultValue: 'ROC curve' })}
        loading={loading}
        error={error}
        truncated={useNamed ? !!pageQuery.truncated : sourceRows.length >= limit}
      />
    );

  const configured = precomputed || (!!labelField && !!scoreField);
  const empty = !configured || main.points.length < 2;
  const emptyText = !configured
    ? t('widget.receiverOperatingCurve.fieldsMissing', {
        defaultValue: 'Fields missing: either fprField + tprField (precomputed) or labelField + scoreField (raw data).'
      })
    : main.positives === 0 || main.negatives === 0
      ? t('widget.receiverOperatingCurve.notComputable', {
          defaultValue: 'ROC cannot be computed: positive or negative samples are missing.'
        })
      : t('widget.noData', { defaultValue: 'No data' });

  // Never truncate silently
  const notes: string[] = [];
  if (!isSample && rows.length >= limit) {
    notes.push(t('widget.cutAtRows', { defaultValue: 'Data cut at {{n}} rows (limit)', n: formatNumber(limit, 0) }));
  }
  if (main.points.length > mainThin.length) {
    notes.push(
      t('widget.receiverOperatingCurve.curveThinned', {
        defaultValue: 'Curve thinned out to {{shown}} of {{all}} points (the end points are kept)',
        shown: formatNumber(mainThin.length, 0),
        all: formatNumber(main.points.length, 0)
      })
    );
  }
  if (isSample) notes.push(t('widget.sampleData', { defaultValue: 'Sample data (editor mode)' }));

  const subtitleParts: string[] = [];
  if (Number.isFinite(main.auc)) subtitleParts.push(`AUC ${formatNumber(main.auc, 3)}`);
  if (hasCompare && Number.isFinite(compare.auc)) subtitleParts.push(`${compareLabel} AUC ${formatNumber(compare.auc, 3)}`);
  if (main.positives > 0) {
    subtitleParts.push(
      t('widget.receiverOperatingCurve.positiveNegative', {
        defaultValue: '{{positives}} positive / {{negatives}} negative',
        positives: formatNumber(main.positives, 0),
        negatives: formatNumber(main.negatives, 0)
      })
    );
  }

  const ticks = niceTicks(0, 1, 6);
  const axisStyle = { fontSize: MARKS.axisFontSize, fill: theme.ink.secondary, fontFamily: MARKS.fontFamily };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: 220,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        padding: 8
      }}
    >
      <ChartFrame
        theme={theme}
        title={resolveI18n(component.content, t) || t('widget.receiverOperatingCurve.title', { defaultValue: 'ROC curve' })}
        showSummary={showSummary(component.properties)}
        summary={subtitleParts.join(' · ') || undefined}
        legend={legend}
        loading={loading}
        error={error}
        empty={empty}
        emptyText={emptyText}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' · ') : undefined}
      >
        {/* The height includes the axis labels (margin bottom/left) */}
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 26, bottom: 24, left: 10 }}>
            {/* Grid: single-colour hairline, never dashed */}
            <CartesianGrid stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
            <XAxis
              type="number"
              dataKey="fpr"
              domain={[0, 1]}
              ticks={ticks}
              tickFormatter={v => formatPercent(v, 0)}
              tick={axisStyle}
              stroke={theme.axis}
              tickLine={false}
              label={{
                value: t('widget.receiverOperatingCurve.fprAxis', { defaultValue: 'False positive rate' }),
                position: 'insideBottom',
                offset: -14,
                fill: theme.ink.secondary,
                fontSize: MARKS.labelFontSize
              }}
            />
            <YAxis
              type="number"
              domain={[0, 1]}
              ticks={ticks}
              tickFormatter={v => formatPercent(v, 0)}
              tick={axisStyle}
              stroke={theme.axis}
              tickLine={false}
              width={56}
              label={<YAxisTitle title={t('widget.receiverOperatingCurve.tprAxis', { defaultValue: 'True positive rate' })} fill={theme.ink.secondary} />}
            />
            <Tooltip content={<RocTooltip theme={theme} mainLabel={mainLabel} compareLabel={compareLabel} />} />
            {/* Reference "random": context line, 1px, solid, no series slot */}
            <Line
              type="linear"
              dataKey="random"
              stroke={theme.ink.muted}
              strokeWidth={1}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              legendType="none"
            />
            <Line
              type="linear"
              dataKey="tpr"
              stroke={colorMain}
              strokeWidth={MARKS.lineWidth}
              dot={false}
              connectNulls
              isAnimationActive={false}
              activeDot={{ r: MARKS.activeDotRadius, fill: colorMain, stroke: theme.surface, strokeWidth: 2 }}
            />
            {hasCompare && (
              <Line
                type="linear"
                dataKey="tprB"
                stroke={colorCompare}
                strokeWidth={MARKS.lineWidth}
                dot={false}
                connectNulls
                isAnimationActive={false}
                activeDot={{ r: MARKS.activeDotRadius, fill: colorCompare, stroke: theme.surface, strokeWidth: 2 }}
              />
            )}
            {best && (
              /* A sparing direct label: only the extreme point, text in an ink colour */
              <ReferenceDot
                x={best.fpr}
                y={best.tpr}
                r={MARKS.dotRadius}
                fill={colorMain}
                stroke={theme.surface}
                strokeWidth={2}
                isFront
                label={{
                  value:
                    best.threshold !== null ? `TPR ${formatPercent(best.tpr, 1)} @ ${formatNumber(best.threshold, 3)}` : `TPR ${formatPercent(best.tpr, 1)}`,
                  position: best.fpr > 0.6 ? 'left' : 'right',
                  fill: theme.ink.primary,
                  fontSize: MARKS.labelFontSize
                }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </ChartFrame>
    </div>
  );
};

export default RocComponent;
