import { usePlotMinHeight } from '../vizkit/plotHeight';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, useVizTheme, MARKS, seriesColor, formatNumber, formatCompact, toNumber } from '../../viz';
import type { TableColumn } from '../../viz';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { showSummary } from '../widgetSummary';

/**
 * Chord diagram: directed flows between nodes arranged on a circle. Its own SVG: recharts knows neither arc
 * segments nor ribbons through the centre.
 */

/** Separator for the edge key - must not occur in node names. */
const SEP = '\u0000';
/** Gap between the segments: 2 degrees. */
const GAP_RAD = (2 * Math.PI) / 180;
/** Segments below this arc length (~8 degrees) get no label. */
const MIN_LABEL_RAD = (8 * Math.PI) / 180;
/** Thickness of the segment band in pixels. */
const BAND = 12;
/** Character budget for segment labels (the rest is in the table). */
const LABEL_MAX_CHARS = 14;

/** Truncate the label to the available width (the rest is in the table). */
const shorten = (text: string, maxChars: number): string => (text.length <= maxChars ? text : text.slice(0, Math.max(1, maxChars - 1)) + '…');

interface Edge {
  source: string;
  target: string;
  value: number;
}

interface Ribbon {
  edge: Edge;
  /** Arc section on the source segment. */
  sa0: number;
  sa1: number;
  /** Arc section on the target segment. */
  ta0: number;
  ta1: number;
}

/** Sample data in the editor: goods flows between five sites. */
const SAMPLE_DATA: any[] = [
  { source: 'Supplier', target: 'Central warehouse', amount: 6800 },
  { source: 'Central warehouse', target: 'Store North', amount: 2600 },
  { source: 'Central warehouse', target: 'Online shop', amount: 1400 },
  { source: 'Store North', target: 'Store South', amount: 1800 },
  { source: 'Central warehouse', target: 'Store South', amount: 600 },
  { source: 'Online shop', target: 'Central warehouse', amount: 250 }
];

export const ChordComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};
  const plotMinHeight = usePlotMinHeight(component);

  const dataLimit = Math.max(1, parseInt(props.dataLimit || '20000', 10) || 20000);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const sourceField = props.sourceField || 'source';
  const targetField = props.targetField || 'target';
  const valueField = props.valueField || 'amount';

  // ---------------------------------------------------------------- Aggregation
  const model = useMemo(() => {
    // Truncate on the page-query path too (the fetch limit does not apply there)
    const used = rows.length > dataLimit ? rows.slice(0, dataLimit) : rows;
    const capped = rows.length - used.length;

    const nodeOrder: string[] = [];
    const nodeSeen = new Set<string>();
    // Merge edges between the same nodes in the same direction
    const acc = new Map<string, Edge>();
    const edgeOrder: string[] = [];
    let skipped = 0;

    used.forEach(r => {
      if (!r) return;
      const v = toNumber(r[valueField]);
      if (v === null) {
        skipped += 1;
        return;
      }
      const source = String(r[sourceField] ?? '-');
      const target = String(r[targetField] ?? '-');
      if (!nodeSeen.has(source)) {
        nodeSeen.add(source);
        nodeOrder.push(source);
      }
      if (!nodeSeen.has(target)) {
        nodeSeen.add(target);
        nodeOrder.push(target);
      }
      const key = source + SEP + target;
      const existing = acc.get(key);
      if (existing) {
        existing.value += v;
      } else {
        acc.set(key, { source, target, value: v });
        edgeOrder.push(key);
      }
    });

    const edges = edgeOrder.map(k => acc.get(k)!).filter(e => e.value > 0);

    // Node total = incoming + outgoing; it carries the arc length
    const nodeSum = new Map<string, number>();
    edges.forEach(e => {
      nodeSum.set(e.source, (nodeSum.get(e.source) || 0) + e.value);
      nodeSum.set(e.target, (nodeSum.get(e.target) || 0) + e.value);
    });
    // Nodes with no remaining edge (only zero values) drop out
    const nodes = nodeOrder.filter(n => (nodeSum.get(n) || 0) > 0);
    const total = nodes.reduce((s, n) => s + (nodeSum.get(n) || 0), 0);

    // Deterministic layout: segments in node order starting at 12 o'clock,
    // with a 2 degree gap; with very many nodes the gap is capped so that the
    // gaps never consume more than half the circle.
    const gap = nodes.length > 0 ? Math.min(GAP_RAD, Math.PI / nodes.length) : 0;
    const avail = 2 * Math.PI - nodes.length * gap;
    const segment = new Map<string, { start: number; end: number }>();
    let cursor = -Math.PI / 2;
    nodes.forEach(n => {
      const span = total > 0 ? (avail * (nodeSum.get(n) || 0)) / total : avail / Math.max(1, nodes.length);
      segment.set(n, { start: cursor, end: cursor + span });
      cursor += span + gap;
    });

    // Ribbon positions within a segment follow the edge order
    const slotCursor = new Map<string, number>();
    nodes.forEach(n => slotCursor.set(n, segment.get(n)!.start));
    const slot = (node: string, value: number): [number, number] => {
      const seg = segment.get(node)!;
      const sum = nodeSum.get(node) || 1;
      const width = ((seg.end - seg.start) * value) / sum;
      const a0 = slotCursor.get(node)!;
      slotCursor.set(node, a0 + width);
      return [a0, a0 + width];
    };
    const ribbons: Ribbon[] = edges.map(e => {
      const [sa0, sa1] = slot(e.source, e.value);
      const [ta0, ta1] = slot(e.target, e.value);
      return { edge: e, sa0, sa1, ta0, ta1 };
    });

    return { nodes, edges, ribbons, segment, nodeSum, total, skipped, capped };
  }, [rows, sourceField, targetField, valueField, dataLimit]);

  /** Colour of a node: fixed slot by first appearance, de-emphasis from the ninth on. */
  const colorOf = useCallback(
    (node: string): string => {
      const idx = model.nodes.indexOf(node);
      return idx >= 0 && idx < 8 ? seriesColor(theme, idx) : theme.deemphasis;
    },
    [model.nodes, theme]
  );

  // ---------------------------------------------------------------- Geometrie
  const { ref: boxRef, size } = useBoxSize();

  const geo = useMemo(() => {
    const cx = size.w / 2;
    const cy = size.h / 2;
    // Leave room for the label on the outside
    const rOut = Math.max(0, Math.min(size.w, size.h) / 2 - 18);
    const rIn = Math.max(0, rOut - BAND);
    return { cx, cy, rOut, rIn };
  }, [size]);

  /** Point on the circle around the centre. */
  const pt = useCallback((angle: number, r: number): [number, number] => [geo.cx + r * Math.cos(angle), geo.cy + r * Math.sin(angle)], [geo.cx, geo.cy]);

  /** Segment band: outer arc out, inner arc back. */
  const bandPath = useCallback(
    (a0: number, a1: number): string => {
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const [x0, y0] = pt(a0, geo.rOut);
      const [x1, y1] = pt(a1, geo.rOut);
      const [x2, y2] = pt(a1, geo.rIn);
      const [x3, y3] = pt(a0, geo.rIn);
      return `M ${x0} ${y0} A ${geo.rOut} ${geo.rOut} 0 ${large} 1 ${x1} ${y1} L ${x2} ${y2} A ${geo.rIn} ${geo.rIn} 0 ${large} 0 ${x3} ${y3} Z`;
    },
    [pt, geo.rOut, geo.rIn]
  );

  /**
   * Ribbon: two arc sections at the inner radius, connected by quadratic
   * Bezier curves with the circle's centre as the control point.
   */
  const ribbonPath = useCallback(
    (r: Ribbon): string => {
      const largeS = r.sa1 - r.sa0 > Math.PI ? 1 : 0;
      const largeT = r.ta1 - r.ta0 > Math.PI ? 1 : 0;
      const [sx0, sy0] = pt(r.sa0, geo.rIn);
      const [sx1, sy1] = pt(r.sa1, geo.rIn);
      const [tx0, ty0] = pt(r.ta0, geo.rIn);
      const [tx1, ty1] = pt(r.ta1, geo.rIn);
      return (
        `M ${sx0} ${sy0} A ${geo.rIn} ${geo.rIn} 0 ${largeS} 1 ${sx1} ${sy1} ` +
        `Q ${geo.cx} ${geo.cy} ${tx0} ${ty0} A ${geo.rIn} ${geo.rIn} 0 ${largeT} 1 ${tx1} ${ty1} ` +
        `Q ${geo.cx} ${geo.cy} ${sx0} ${sy0} Z`
      );
    },
    [pt, geo.rIn, geo.cx, geo.cy]
  );

  // ---------------------------------------------------------------- Rahmenangaben
  const subtitle = [
    `${fieldLabel(sourceField, t)} → ${fieldLabel(targetField, t)}`,
    t('widget.nodeCount', { defaultValue: '{{n}} nodes', n: formatNumber(model.nodes.length) }),
    t('widget.edgeCount', { defaultValue: '{{n}} edges', n: formatNumber(model.edges.length) }),
    t('widget.totalOf', { defaultValue: 'Total {{value}}', value: formatCompact(model.edges.reduce((s, e) => s + e.value, 0)) })
  ].join(' · ');

  const smallSegments = model.nodes.some(n => {
    const seg = model.segment.get(n)!;
    return seg.end - seg.start <= MIN_LABEL_RAD;
  });

  const notes: string[] = [];
  if (model.capped > 0) {
    notes.push(
      t('widget.chord.capped', {
        defaultValue: 'Truncated: only the first {{limit}} rows were evaluated ({{dropped}} more ignored).',
        limit: formatNumber(dataLimit),
        dropped: formatNumber(model.capped)
      })
    );
  }
  if (model.skipped > 0) {
    notes.push(
      t('widget.skippedNonNumeric', {
        defaultValue: '{{n}} rows without a numeric value ({{field}}) were skipped.',
        n: formatNumber(model.skipped),
        field: valueField
      })
    );
  }
  if (model.nodes.length > 8) {
    notes.push(
      t('widget.chord.eightColours', {
        defaultValue: 'Only the first 8 nodes carry a colour of their own; {{n}} more use the muted tone.',
        n: formatNumber(model.nodes.length - 8)
      })
    );
  }
  if (smallSegments) {
    notes.push(
      t('widget.chord.smallSegments', {
        defaultValue: 'Small segments carry no label; all names and values are in the table.'
      })
    );
  }
  if (model.nodes.some(n => n.length > LABEL_MAX_CHARS)) {
    notes.push(
      t('widget.chord.labelsShortened', {
        defaultValue: 'Segment labels shortened (…); the full names are in the table.'
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'source', label: fieldLabel(sourceField, t), align: 'left' },
    { key: 'target', label: fieldLabel(targetField, t), align: 'left' },
    { key: 'value', label: fieldLabel(valueField, t), align: 'right' }
  ];
  const tableRows = useMemo(() => model.edges.map(e => ({ source: e.source, target: e.target, value: e.value })), [model.edges]);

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
        title={resolveI18n(component.content, t) || 'Chord'}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        loading={loading}
        error={error}
        empty={model.edges.length === 0 && !loading}
        emptyText={t('widget.chord.noEdges', { defaultValue: 'No edges' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: plotMinHeight }}>
          {size.w > 0 && size.h > 0 && geo.rIn > 8 && (
            <svg width={size.w} height={size.h} style={{ display: 'block' }}>
              {/* Ribbons first, so that the segments cover their edges cleanly */}
              {model.ribbons.map((r, i) => (
                <path key={`r-${i}`} d={ribbonPath(r)} fill={colorOf(r.edge.source)} opacity={0.4} stroke="none">
                  <title>{`${r.edge.source} → ${r.edge.target}: ${formatNumber(r.edge.value, Number.isInteger(r.edge.value) ? 0 : 2)}`}</title>
                </path>
              ))}

              {/* Segments: arc length proportional to the node sum (in + out) */}
              {model.nodes.map(node => {
                const seg = model.segment.get(node)!;
                return (
                  <path key={`s-${node}`} d={bandPath(seg.start, seg.end)} fill={colorOf(node)}>
                    <title>{`${node}: ${formatNumber(model.nodeSum.get(node) || 0, 0)}`}</title>
                  </path>
                );
              })}

              {/* Label outside the arc - only when the segment is large enough */}
              {model.nodes.map(node => {
                const seg = model.segment.get(node)!;
                if (seg.end - seg.start <= MIN_LABEL_RAD) return null;
                const mid = (seg.start + seg.end) / 2;
                const [x, y] = pt(mid, geo.rOut + 5);
                const cos = Math.cos(mid);
                const anchor = cos > 0.15 ? 'start' : cos < -0.15 ? 'end' : 'middle';
                // Above the circle put it above the line, below it, below
                const dy = Math.sin(mid) > 0.3 ? 9 : Math.sin(mid) < -0.3 ? -1 : 4;
                return (
                  <text key={`l-${node}`} x={x} y={y + dy} textAnchor={anchor} fontSize={MARKS.axisFontSize} fill={theme.ink.secondary}>
                    {shorten(node, LABEL_MAX_CHARS)}
                  </text>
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
 * Observe the container size - the height includes the labels. The node reaches the state via a callback
 * ref: in the empty and error states ChartFrame renders no children, so the measuring container only comes
 * into existence later.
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

export default ChordComponent;
