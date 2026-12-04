import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getAuthHeaders, getBackendUrl } from '../../utils/backend';
import { resolveAll, resolveI18n, substituteVarsSql } from '../../utils/textResolve';
import {
  ChartFrame,
  MARKS,
  applyFormat,
  formatNumber,
  formatPercent,
  inkOnFill,
  toNumber,
  tooltipStyle,
  useVizTheme
} from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlForVars, datasetFetch } from '../../utils/registeredQuery';

/**
 * Funnel: ordered stages with drop-off relative to the previous stage. Key decisions: - Stages are ORDINAL,
 * not nominal categories.
 */

const MIN_ROW_HEIGHT = 20;
const LABEL_PADDING = 10;
/** Rough text width for the fit check: average character width of the system sans. */
const estimateTextWidth = (text: string, fontSize: number): number => text.length * fontSize * 0.58;

const SAMPLE_STAGES = [
  { label: 'Opened', value: 12400 },
  { label: 'Reviewed', value: 9850 },
  { label: 'Signed up', value: 6120 },
  { label: 'In the basket', value: 3480 },
  { label: 'Paid', value: 1940 }
];

interface Stage {
  label: string;
  value: number | null;
}

const useElementSize = (): [React.RefObject<HTMLDivElement>, { width: number; height: number }] => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
};

export const FunnelComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const t = i18next.t.bind(i18next) as any;
  const theme = useVizTheme();
  const props = component.properties || {};

  const format = String(props.format || 'compact');
  const decimals = Number.isFinite(Number(props.decimals)) && String(props.decimals).trim() !== ''
    ? Math.max(0, Math.min(6, Number(props.decimals)))
    : 1;
  const labelField = String(props.labelField || '');
  const valueField = String(props.valueField || '');

  const pageQuery = usePageQuery(props.queryName || null);
  const [ownRows, setOwnRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadData = useCallback(async (force?: boolean) => {
    if (pageQuery.exists) {
      setError(null);
      return;
    }
    const datasetId = (component as any).dataset;
    const query = props.query;
    if (!datasetId || !query) {
      setOwnRows([]);
      setError(null);
      return;
    }
    const listenSource = String(props.listenTo || 'capiscoSelectedRow');
    const selectedRow = (window as any)[listenSource] || null;
    const resolved = sqlForVars(String(query), selectedRow);
    if (!force && resolved === lastQueryRef.current) return;
    lastQueryRef.current = resolved;
    try {
      setLoading(true);
      setError(null);
      const limit = parseInt(String(props.dataLimit || '1000'), 10);
      const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
        method: 'POST',
        headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 1000 : limit }),
        credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      const result = await resp.json();
      setOwnRows(Array.isArray(result.rows) ? result.rows : []);
    } catch (err) {
      setError(t('widget.funnelLoadFailed', { defaultValue: 'The funnel data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
      setOwnRows([]);
    } finally {
      setLoading(false);
    }
     
  }, [pageQuery.exists, props.query, props.dataLimit, props.listenTo, (component as any).dataset]);

  useEffect(() => { void loadData(true); }, [loadData]);

  useEffect(() => {
    const onSelection = () => void loadData(false);
    const onForced = () => void loadData(true);
    document.addEventListener('row-selected', onSelection);
    document.addEventListener('appbuilder-filters-changed', onForced);
    document.addEventListener('appbuilder-data-changed', onForced);
    return () => {
      document.removeEventListener('row-selected', onSelection);
      document.removeEventListener('appbuilder-filters-changed', onForced);
      document.removeEventListener('appbuilder-data-changed', onForced);
    };
  }, [loadData]);

  const rows = pageQuery.exists ? pageQuery.data : ownRows;

  // Stages either from the JSON definition (fields of one row) or from rows.
  const parsed = useMemo<{ stages: Stage[]; error: string | null; sample: boolean }>(() => {
    const raw = String(props.stages || '').trim();
    if (raw) {
      try {
        const defs = JSON.parse(raw);
        if (!Array.isArray(defs)) throw new Error(t('widget.expectedList', { defaultValue: 'A list is expected' }));
        const row = rows[0] || null;
        // A stage can take its value from a field of the rows ("field", summed
        // over all rows - a tenant-scoped query returns one row per tenant)
        // OR bring it along directly ("value") - the latter for fixed figures
        // that do not come from the query.
        const stages = defs.map((d: any, i: number) => {
          const literal = d?.value !== undefined && d?.value !== null && d?.value !== ''
            ? toNumber(d.value)
            : null;
          const fieldName = String(d?.field ?? '');
          const values = fieldName ? rows.map((r: any) => toNumber(r?.[fieldName])).filter((v: number | null): v is number => v !== null) : [];
          const fromRow = values.length ? values.reduce((a: number, b: number) => a + b, 0) : null;
          const fallback = editMode && literal === null && fromRow === null
            ? SAMPLE_STAGES[i % SAMPLE_STAGES.length].value
            : null;
          return {
            label: d?.label ? resolveI18n(String(d.label), t) : String(d?.field ?? t('widget.funnel.stageN', { defaultValue: 'Stage {{n}}', n: i + 1 })),
            value: fromRow ?? literal ?? fallback
          };
        });
        return { stages, error: null, sample: !row && editMode };
      } catch (e) {
        return {
          stages: [],
          error: t('widget.funnel.stagesJsonInvalid', { defaultValue: 'The stage JSON is not valid: ' })
            + (e instanceof Error ? e.message : String(e)),
          sample: false
        };
      }
    }
    if (labelField && valueField && rows.length > 0) {
      return {
        stages: rows.map((r) => ({ label: String(r?.[labelField] ?? '-'), value: toNumber(r?.[valueField]) })),
        error: null,
        sample: false
      };
    }
    if (editMode) return { stages: SAMPLE_STAGES, error: null, sample: true };
    return { stages: [], error: null, sample: false };
  }, [props.stages, rows, labelField, valueField, editMode]);

  // Ordinal scale: more stages than steps would give two neighbours the same
  // colour.
  const maxStages = theme.ordinal.length;
  const stages = parsed.stages.slice(0, maxStages);
  const notes: string[] = [];
  if (parsed.stages.length > maxStages) {
    notes.push(t('widget.funnel.stagesTruncated', {
      defaultValue: '{{n}} more stages are not drawn (the ordinal scale has {{max}} steps).',
      n: parsed.stages.length - maxStages,
      max: maxStages
    }));
  }
  if (parsed.sample) notes.push(t('widget.sampleData', { defaultValue: 'Sample data (editor mode)' }));
  const truncatedNote = notes.length > 0 ? notes.join(' · ') : undefined;
  // Viewer: stages without a single value are not a funnel - show the neutral
  // empty state instead of a column of dashes.
  const hasValues = stages.some((s) => s.value !== null);
  const configured = String(props.stages || '').trim() !== '' || (!!labelField && !!valueField);

  const reference = useMemo(() => {
    const values = stages.map((s) => s.value).filter((v): v is number => v !== null);
    return values.length > 0 ? Math.max(...values) : 0;
  }, [stages]);
  const startValue = stages.length > 0 && stages[0].value !== null ? stages[0].value : null;

  const enriched = useMemo(() => stages.map((s, i) => {
    const prev = i > 0 ? stages[i - 1].value : null;
    const share = s.value !== null && startValue !== null && startValue !== 0 ? s.value / startValue : null;
    const drop = s.value !== null && prev !== null && prev !== 0 ? (prev - s.value) / prev : null;
    // Ordinal step: first stage lightest, last stage darkest
    const color = theme.ordinal[stages.length <= 1
      ? theme.ordinal.length - 1
      : Math.round((i / (stages.length - 1)) * (theme.ordinal.length - 1))];
    return { ...s, share, drop, color };
  }), [stages, startValue, theme.ordinal]);

  const [plotRef, plotSize] = useElementSize();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);

  const metricsWidth = Math.max(120, Math.min(190, Math.round(plotSize.width * 0.34)));
  const trackWidth = Math.max(40, plotSize.width - metricsWidth - 12);
  const rowHeight = Math.max(
    MIN_ROW_HEIGHT,
    stages.length > 0
      ? Math.floor((plotSize.height - (stages.length - 1) * MARKS.surfaceGap) / stages.length)
      : MIN_ROW_HEIGHT
  );
  const barHeight = Math.min(MARKS.barMaxThickness, Math.max(10, rowHeight - MARKS.surfaceGap));

  const tableColumns = [
    { key: 'label', label: t('widget.funnel.stage', { defaultValue: 'Stage' }), align: 'left' as const },
    { key: 'value', label: t('widget.value', { defaultValue: 'Value' }), format },
    { key: 'share', label: t('widget.funnel.shareOfStart', { defaultValue: 'Share of the start' }), format: 'percent' },
    { key: 'drop', label: t('widget.funnel.dropFromPrevious', { defaultValue: 'Drop from the previous stage' }), format: 'percent' }
  ];
  const tableRows = enriched.map((s) => ({ label: s.label, value: s.value, share: s.share, drop: s.drop }));

  const title = resolveAll(resolveI18n(props.label || component.content, t), rows[0] || null) || (editMode ? 'Funnel' : '');

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        padding: 12
      }}
    >
      <ChartFrame
        theme={theme}
        title={title}
        subtitle={resolveI18n(props.description, t) || undefined}
        loading={loading || pageQuery.loading}
        error={parsed.error || (pageQuery.exists ? pageQuery.error : error)}
        empty={enriched.length === 0 || !hasValues}
        emptyText={!configured && editMode
          ? t('widget.funnel.noStages', { defaultValue: 'No stages configured' })
          : t('widget.noData', { defaultValue: 'No data' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={truncatedNote}
      >
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        {/* What the numeric column means - otherwise three numbers side by side are a guess */}
        <div
          style={{
            flex: '0 0 auto',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            width: metricsWidth,
            marginLeft: trackWidth + 8,
            fontSize: '11px',
            color: theme.ink.muted,
            paddingBottom: 4
          }}
        >
          <span>{t('widget.value', { defaultValue: "Value" })}</span>
          <span>{t('widget.share', { defaultValue: 'Share' })}</span>
          <span>{t('widget.funnel.drop', { defaultValue: "Drop" })}</span>
        </div>
        <div ref={plotRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          {enriched.map((s, i) => {
            const barWidth = s.value !== null && reference > 0 ? Math.max(2, (s.value / reference) * trackWidth) : 2;
            const labelWidth = estimateTextWidth(s.label, MARKS.labelFontSize);
            // Only label when the text fits into the bar with room to spare
            const labelInside = labelWidth + LABEL_PADDING * 2 + 6 <= barWidth && barHeight >= 16;
            return (
              <div
                key={`${s.label}-${i}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  height: rowHeight,
                  minHeight: MIN_ROW_HEIGHT,
                  marginBottom: i === enriched.length - 1 ? 0 : MARKS.surfaceGap,
                  cursor: 'default'
                }}
                onMouseMove={(e) => setTip({
                  x: e.clientX,
                  y: e.clientY,
                  lines: [
                    s.label,
                    t('widget.valueColon', {
                      defaultValue: 'Value: {{value}}',
                      value: formatNumber(s.value, Number.isInteger(s.value as number) ? 0 : 2)
                    }),
                    t('widget.funnel.shareOfStartColon', {
                      defaultValue: 'Share of the start: {{value}}',
                      value: s.share === null ? '-' : formatPercent(s.share, 1)
                    }),
                    t('widget.funnel.dropFromPreviousColon', {
                      defaultValue: 'Drop from the previous stage: {{value}}',
                      value: s.drop === null ? '-' : formatPercent(s.drop, 1)
                    })
                  ]
                })}
                onMouseLeave={() => setTip(null)}
              >
                <div style={{ width: trackWidth, flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div
                    style={{
                      width: barWidth,
                      height: barHeight,
                      flex: '0 0 auto',
                      background: s.color,
                      // A 4px radius at the data end, the baseline stays sharp
                      borderRadius: `0 ${MARKS.barRadius}px ${MARKS.barRadius}px 0`,
                      display: 'flex',
                      alignItems: 'center',
                      paddingLeft: labelInside ? LABEL_PADDING : 0,
                      boxSizing: 'border-box'
                    }}
                  >
                    {labelInside && (
                      <span
                        style={{
                          fontSize: MARKS.labelFontSize,
                          fontWeight: 500,
                          // A label INSIDE a fill gets the matching ink colour
                          color: inkOnFill(s.color),
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {s.label}
                      </span>
                    )}
                  </div>
                  {!labelInside && (
                    <span style={{ fontSize: MARKS.labelFontSize, color: theme.ink.secondary, whiteSpace: 'nowrap' }}>
                      {s.label}
                    </span>
                  )}
                </div>

                <div
                  style={{
                    flex: '0 0 auto',
                    width: metricsWidth,
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'flex-end',
                    gap: 8,
                    fontSize: MARKS.labelFontSize,
                    fontVariantNumeric: 'tabular-nums'
                  }}
                >
                  <span style={{ color: theme.ink.primary, fontWeight: 600 }}>{applyFormat(s.value, format, decimals)}</span>
                  <span style={{ color: theme.ink.secondary }}>{s.share === null ? '-' : formatPercent(s.share, 0)}</span>
                  <span style={{ color: theme.ink.muted }}>
                    {s.drop === null ? '-' : `-${formatPercent(s.drop, 0)}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        </div>
      </ChartFrame>

      {tip && (
        <div style={{ ...tooltipStyle(theme), position: 'fixed', left: tip.x + 12, top: tip.y + 12, pointerEvents: 'none', zIndex: 60 }}>
          {tip.lines.map((line, i) => (
            <div key={i} style={{ color: i === 0 ? theme.ink.primary : theme.ink.secondary, fontWeight: i === 0 ? 600 : 400 }}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
};

export default FunnelComponent;
