import { usePlotMinHeight } from '../vizkit/plotHeight';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { translate } from '../../utils/translate';
import { useTranslation } from 'react-i18next';
import { Sankey, Tooltip } from 'recharts';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, tooltipStyle, useVizTheme, MARKS, seriesColor, formatNumber, formatCompact, toNumber, tabularNums } from '../../viz';
import type { TableColumn } from '../../viz';
import { pinnedColor } from '../vizkit/colors';
import { textMap } from '../vizkit/options';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';
import { fieldLabel } from '../../utils/fieldLabels';
import { showSummary } from '../widgetSummary';

/**
 * Flow diagram (Sankey) for quantities flowing between stations. The input form is an edge list: every row
 * is a flow from a source to a target with a value.
 */

const NODE_WIDTH = 12;
const NODE_PADDING = 14;

/** Sample data in the editor: a small flow source -> campaign -> outcome. */
const SAMPLE_DATA: any[] = [
  { source: 'Web', target: 'Campaign A', amount: 420 },
  { source: 'Web', target: 'Campaign B', amount: 180 },
  { source: 'App', target: 'Campaign A', amount: 260 },
  { source: 'App', target: 'Campaign B', amount: 140 },
  { source: 'Store', target: 'Campaign B', amount: 90 },
  { source: 'Campaign A', target: 'Purchase', amount: 560 },
  { source: 'Campaign A', target: 'Follow-up', amount: 120 },
  { source: 'Campaign B', target: 'Purchase', amount: 250 },
  { source: 'Campaign B', target: 'No purchase', amount: 160 }
];

interface FlowLink {
  source: number;
  target: number;
  value: number;
}

interface FlowModel {
  nodes: Array<{ name: string }>;
  links: FlowLink[];
  /** Names of the first cycle found, empty when none exists. */
  cycle: string[];
  skipped: number;
  selfLoops: number;
  truncated: boolean;
  total: number;
}

/**
 * Cycle detection by depth-first search with three states (unvisited, open,
 * done). An edge to an OPEN node is a back edge - the path to it is the cycle
 * that gets reported.
 */
const findCycle = (nodeCount: number, links: FlowLink[]): number[] => {
  const adjacency: number[][] = Array.from({ length: nodeCount }, () => []);
  links.forEach(l => adjacency[l.source].push(l.target));
  const state = new Array<number>(nodeCount).fill(0); // 0=unvisited, 1=open, 2=done
  const path: number[] = [];
  const walk = (node: number): number[] | null => {
    state[node] = 1;
    path.push(node);
    for (const next of adjacency[node]) {
      if (state[next] === 1) {
        return path.slice(path.indexOf(next)).concat(next);
      }
      if (state[next] === 0) {
        const found = walk(next);
        if (found) return found;
      }
    }
    state[node] = 2;
    path.pop();
    return null;
  };
  for (let i = 0; i < nodeCount; i += 1) {
    if (state[i] === 0) {
      const found = walk(i);
      if (found) return found;
    }
  }
  return [];
};

export const SankeyComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  const plotMinHeight = usePlotMinHeight(component);

  const dataLimit = Math.max(1, parseInt(props.dataLimit || '1000', 10) || 1000);

  const { rows, loading, error } = useWidgetRows(component, editMode, SAMPLE_DATA);
  const sourceField = props.sourceField || 'source';
  const targetField = props.targetField || 'target';
  const valueField = props.valueField || 'amount';

  // ---------------------------------------------------------------- Preparation
  const model: FlowModel = useMemo(() => {
    const used = rows.slice(0, dataLimit);
    const nodeIndex = new Map<string, number>();
    const nodes: Array<{ name: string }> = [];
    // Assign the slot in order of first appearance - that order also decides
    // the colour later and must not shift.
    const nodeOf = (name: string): number => {
      const known = nodeIndex.get(name);
      if (known !== undefined) return known;
      const idx = nodes.length;
      nodeIndex.set(name, idx);
      nodes.push({ name });
      return idx;
    };

    // Sum identical edges; count unusable rows rather than guessing
    const linkSums = new Map<string, FlowLink>();
    let skipped = 0;
    let selfLoops = 0;
    used.forEach(r => {
      const source = r?.[sourceField];
      const target = r?.[targetField];
      const value = toNumber(r?.[valueField]);
      if (
        source === null ||
        source === undefined ||
        String(source) === '' ||
        target === null ||
        target === undefined ||
        String(target) === '' ||
        value === null ||
        value <= 0
      ) {
        skipped += 1;
        return;
      }
      const sName = String(source);
      const tName = String(target);
      if (sName === tName) {
        // A self-reference is the smallest cycle - it cannot be drawn
        selfLoops += 1;
        return;
      }
      const s = nodeOf(sName);
      const tIdx = nodeOf(tName);
      const key = s + '\u0000' + tIdx;
      const existing = linkSums.get(key);
      if (existing) existing.value += value;
      else linkSums.set(key, { source: s, target: tIdx, value });
    });

    const links = Array.from(linkSums.values());
    const cycleIdx = findCycle(nodes.length, links);
    const total = links.reduce((sum, l) => sum + l.value, 0);

    return {
      nodes,
      links,
      cycle: cycleIdx.map(i => nodes[i].name),
      skipped,
      selfLoops,
      truncated: rows.length > used.length,
      total
    };
  }, [rows, sourceField, targetField, valueField, dataLimit]);

  // Node colour: fixed slot by first appearance, never by rank
  const colorMap = useMemo(() => textMap(props.colorMap), [props.colorMap]);
  const colorOf = useCallback(
    (index: number): string => pinnedColor(theme, colorMap, String(model.nodes[index]?.name ?? '')) ?? seriesColor(theme, index),
    [theme, colorMap, model.nodes]
  );

  const { ref: boxRef, size } = useBoxSize();

  // ---------------------------------------------------------------- Renderer
  /** Node: a rectangle in the slot colour plus a direct label with a compact value. */
  const renderNode = useCallback(
    (nodeProps: any) => {
      const { x, y, width, height, index, payload } = nodeProps;
      const onRight = x + width > size.w / 2;
      const labelX = onRight ? x - 6 : x + width + 6;
      return (
        <g>
          <rect x={x} y={y} width={width} height={height} rx={2} fill={colorOf(index)} />
          <text
            x={labelX}
            y={y + height / 2}
            dominantBaseline="middle"
            textAnchor={onRight ? 'end' : 'start'}
            fontSize={MARKS.labelFontSize}
            fill={theme.ink.primary}
            style={{ fontFamily: MARKS.fontFamily }}
          >
            {payload?.name}
            <tspan fill={theme.ink.muted}>{' ' + formatCompact(payload?.value)}</tspan>
          </text>
        </g>
      );
    },
    [colorOf, size.w, theme]
  );

  /** Link: a semi-transparent band in the colour of the source node. */
  const renderLink = useCallback(
    (linkProps: any) => {
      const { sourceX, sourceY, sourceControlX, targetX, targetY, targetControlX, linkWidth, payload } = linkProps;
      const sourceIdx = model.nodes.findIndex(n => n.name === payload?.source?.name);
      return (
        <path
          d={`M${sourceX},${sourceY} C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`}
          fill="none"
          stroke={colorOf(sourceIdx < 0 ? 0 : sourceIdx)}
          strokeWidth={Math.max(1, linkWidth)}
          strokeOpacity={0.3}
        />
      );
    },
    [colorOf, model.nodes]
  );

  /** Tooltip: node or flow, values via formatNumber. */
  const renderTip = useCallback(
    (tip: any) => {
      if (!tip?.active || !tip?.payload || tip.payload.length === 0) return null;
      const el = tip.payload[0]?.payload;
      const data = el?.payload;
      if (!data) return null;
      const isLink = !!(data.source && data.target);
      return (
        <div style={{ ...tooltipStyle(theme), whiteSpace: 'nowrap' }}>
          <div style={{ color: theme.ink.secondary, marginBottom: 3 }}>{isLink ? `${data.source.name} → ${data.target.name}` : String(data.name ?? '-')}</div>
          <div style={tabularNums}>
            {fieldLabel(valueField, t)}: {formatNumber(data.value)}
          </div>
        </div>
      );
    },
    [theme, valueField]
  );

  // ---------------------------------------------------------------- Frame details
  const cycleMessage =
    model.cycle.length > 0
      ? t('widget.sankey.cycle', {
          defaultValue: 'A cyclic flow was found ({{cycle}}). A flow diagram cannot draw loops - prepare the data so that every flow runs forwards only.',
          cycle: model.cycle.join(' → ')
        })
      : null;

  const notes: string[] = [];
  if (model.truncated) {
    notes.push(
      t('widget.rowsCapped', {
        defaultValue: 'Truncated: only the first {{limit}} of {{all}} rows were evaluated.',
        limit: formatNumber(dataLimit),
        all: formatNumber(rows.length)
      })
    );
  }
  if (model.skipped > 0) {
    notes.push(
      t('widget.sankey.skipped', {
        defaultValue: '{{n}} rows without a source, target or positive value were skipped.',
        n: formatNumber(model.skipped)
      })
    );
  }
  if (model.selfLoops > 0) {
    notes.push(
      t('widget.sankey.selfLoops', {
        defaultValue: '{{n}} self references (source = target) were skipped.',
        n: formatNumber(model.selfLoops)
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'source', label: fieldLabel(sourceField, t), align: 'left' },
    { key: 'target', label: fieldLabel(targetField, t), align: 'left' },
    { key: 'value', label: fieldLabel(valueField, t), align: 'right', format: 'integer' }
  ];
  const tableRows = useMemo(
    () =>
      model.links.map(l => ({
        source: model.nodes[l.source].name,
        target: model.nodes[l.target].name,
        value: l.value
      })),
    [model.links, model.nodes]
  );

  const subtitle = [
    t('widget.nodeCount', { defaultValue: '{{n}} nodes', n: formatNumber(model.nodes.length) }),
    t('widget.sankey.flowCount', { defaultValue: '{{n}} flows', n: formatNumber(model.links.length) }),
    t('widget.totalOf', { defaultValue: 'Total {{value}}', value: formatNumber(model.total) })
  ].join(' · ');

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
        title={resolveI18n(component.content, t) || t('widget.sankey.title', { defaultValue: 'Flow diagram' })}
        showSummary={showSummary(component.properties)}
        summary={subtitle}
        loading={loading}
        error={error || cycleMessage}
        empty={model.links.length === 0 && !loading}
        emptyText={t('widget.sankey.noFlows', { defaultValue: 'No flows that can be evaluated' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: plotMinHeight }}>
          {size.w > 0 && size.h > 0 && model.links.length > 0 && !cycleMessage && (
            <RenderGuard theme={theme}>
              <Sankey
                width={size.w}
                height={size.h}
                data={{ nodes: model.nodes, links: model.links }}
                nodeWidth={NODE_WIDTH}
                nodePadding={NODE_PADDING}
                margin={{ top: 8, right: 8, bottom: 8, left: 8 }}
                node={renderNode}
                link={renderLink}
              >
                <Tooltip content={renderTip} />
              </Sankey>
            </RenderGuard>
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

/**
 * A second net against render errors of the recharts Sankey (e.g. a cycle our
 * own check does not cover): catches the exception and shows an
 * understandable message instead of a white page.
 */
class RenderGuard extends React.Component<{ theme: any; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev: { children: React.ReactNode }) {
    // New data gets a fresh chance
    if (this.state.failed && prev.children !== this.props.children) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            fontSize: '12px',
            color: this.props.theme.status.critical,
            textAlign: 'center',
            padding: 12
          }}
        >
          {translate('props.sankey.drawFailed', 'The flow diagram could not be drawn - the data probably contains a cycle.')}
        </div>
      );
    }
    return this.props.children as any;
  }
}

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

export default SankeyComponent;
