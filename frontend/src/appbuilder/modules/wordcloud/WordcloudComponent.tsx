import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle, useVizTheme, MARKS, seriesColor, formatNumber, toNumber, tabularNums } from '../../viz';
import type { TableColumn } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { uiLocale } from '../../../utils/intlLocale';
import { showSummary } from '../widgetSummary';

/**
 * Word cloud from a text field with an optional weight. Deliberately NO layout library and no spiral
 * packing: the words flow into lines in descending order of weight (flex-wrap).
 */

const MAX_WORDS_DEFAULT = 60;
const FONT_MIN = 12;
const FONT_MAX = 34;

interface Word {
  text: string;
  weight: number;
  count: number;
}

/** Sample data in the editor: terms with a visible spread of weights. */
const SAMPLE_DATA = [
  { term: 'Delivery', weight: 96 },
  { term: 'Order', weight: 81 },
  { term: 'Customer', weight: 64 },
  { term: 'Price', weight: 55 },
  { term: 'Quality', weight: 47 },
  { term: 'Contract', weight: 38 },
  { term: 'Store', weight: 31 },
  { term: 'Discount', weight: 27 },
  { term: 'Term', weight: 22 },
  { term: 'Rating', weight: 19 },
  { term: 'Warranty', weight: 15 },
  { term: 'Return', weight: 12 },
  { term: 'Reminder', weight: 9 },
  { term: 'Account', weight: 7 },
  { term: 'Advice', weight: 5 }
];

export const WordcloudComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};

  const weightField = props.weightField || '';
  const maxWords = Math.max(1, parseInt(props.maxWords || String(MAX_WORDS_DEFAULT), 10) || MAX_WORDS_DEFAULT);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const textField = props.textField || 'term';

  // ---------------------------------------------------------------- Aggregation
  const model = useMemo(() => {
    // Identical texts are combined: with a weight field as a sum, without one
    // the frequency of the text counts.
    const acc = new Map<string, Word>();
    rows.forEach(r => {
      if (!r) return;
      const raw = r[textField];
      if (raw === null || raw === undefined) return;
      const text = String(raw).trim();
      if (text === '') return;
      let bucket = acc.get(text);
      if (!bucket) {
        bucket = { text, weight: 0, count: 0 };
        acc.set(text, bucket);
      }
      bucket.count += 1;
      if (weightField) {
        const w = toNumber(r[weightField]);
        if (w !== null && w > 0) bucket.weight += w;
      } else {
        bucket.weight += 1;
      }
    });

    // Descending by weight, alphabetically on a tie - deterministic.
    const all = Array.from(acc.values())
      .filter(w => w.weight > 0)
      .sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text, uiLocale()));

    const shown = all.slice(0, maxWords);

    let lo = Infinity;
    let hi = -Infinity;
    shown.forEach(w => {
      if (w.weight < lo) lo = w.weight;
      if (w.weight > hi) hi = w.weight;
    });
    if (!Number.isFinite(lo)) {
      lo = 0;
      hi = 0;
    }

    return { all, shown, lo, hi };
  }, [rows, textField, weightField, maxWords]);

  // Font size by the square root of the weight, between FONT_MIN and FONT_MAX
  const fontSizeOf = useCallback(
    (weight: number): number => {
      const sLo = Math.sqrt(model.lo);
      const sHi = Math.sqrt(model.hi);
      if (sHi === sLo) return (FONT_MIN + FONT_MAX) / 2;
      return FONT_MIN + ((Math.sqrt(weight) - sLo) / (sHi - sLo)) * (FONT_MAX - FONT_MIN);
    },
    [model.lo, model.hi]
  );

  // ------------------------------------------------------------------ Tooltip
  const [hover, setHover] = useState<{ word: Word; px: number; py: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const onWordMove = useCallback((word: Word, event: React.MouseEvent) => {
    const el = boxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setHover({ word, px: event.clientX - rect.left, py: event.clientY - rect.top });
  }, []);

  // ---------------------------------------------------------------- Frame details
  const weightLabel = weightField
    ? t('widget.sumOfField', { defaultValue: 'Total {{field}}', field: weightField })
    : t('widget.frequency', { defaultValue: 'Frequency' });
  const subtitle = [textField, weightLabel, t('widget.wordcloud.termCount', { defaultValue: '{{n}} terms', n: formatNumber(model.shown.length) })].join(' · ');

  const notes: string[] = [];
  if (model.all.length > model.shown.length) {
    notes.push(
      t('widget.wordcloud.capped', {
        defaultValue: 'Truncated: {{shown}} of {{all}} terms drawn (the heaviest; limit {{limit}}). All terms are in the table.',
        shown: formatNumber(model.shown.length),
        all: formatNumber(model.all.length),
        limit: formatNumber(maxWords)
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'text', label: fieldLabel(textField, t), align: 'left' },
    { key: 'weight', label: weightLabel, align: 'right' },
    ...(weightField ? [{ key: 'count', label: t('widget.wordcloud.rowCount', { defaultValue: 'Row count' }), align: 'right' as const }] : [])
  ];
  const tableRows = useMemo(() => model.all.map(w => ({ text: w.text, weight: w.weight, count: w.count })), [model.all]);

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
        title={resolveI18n(component.content, t) || t('widget.wordcloud.title', { defaultValue: 'Word cloud' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        loading={loading}
        error={error}
        empty={model.shown.length === 0 && !loading}
        emptyText={t('widget.wordcloud.noTerms', { defaultValue: 'No terms that can be evaluated' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0, overflow: 'auto' }} onMouseLeave={() => setHover(null)}>
          {/* Line flow instead of spiral packing: deterministic and stable */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              justifyContent: 'center',
              alignContent: 'center',
              gap: '2px 10px',
              minHeight: '100%',
              padding: '4px 2px'
            }}
          >
            {model.shown.map((w, i) => (
              <span
                key={w.text}
                onMouseMove={e => onWordMove(w, e)}
                onMouseLeave={() => setHover(null)}
                style={{
                  fontSize: fontSizeOf(w.weight),
                  fontFamily: MARKS.fontFamily,
                  fontWeight: 600,
                  lineHeight: 1.25,
                  color: seriesColor(theme, i),
                  cursor: 'default',
                  whiteSpace: 'nowrap',
                  opacity: hover && hover.word !== w ? 0.55 : 1,
                  transition: 'opacity 80ms linear'
                }}
              >
                {w.text}
              </span>
            ))}
          </div>

          {hover && (
            <div
              style={{
                ...tooltipStyle(theme),
                position: 'absolute',
                left: Math.min(hover.px + 12, Math.max(0, (boxRef.current?.clientWidth || 0) - 180)),
                top: Math.max(0, hover.py - 40),
                pointerEvents: 'none',
                whiteSpace: 'nowrap'
              }}
            >
              <div style={{ color: theme.ink.secondary, marginBottom: 3 }}>{hover.word.text}</div>
              <div style={tabularNums}>
                {weightLabel}: {formatNumber(hover.word.weight, Number.isInteger(hover.word.weight) ? 0 : 2)}
              </div>
              {weightField && (
                <div style={{ ...tabularNums, color: theme.ink.secondary }}>
                  {t('widget.wordcloud.rowCountColon', {
                    defaultValue: 'Row count: {{value}}',
                    value: formatNumber(hover.word.count)
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </ChartFrame>
    </div>
  );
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
        const limit = parseInt(component.properties?.dataLimit || '20000', 10);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: resolved, limit: Number.isNaN(limit) ? 20000 : limit }),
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

export default WordcloudComponent;
