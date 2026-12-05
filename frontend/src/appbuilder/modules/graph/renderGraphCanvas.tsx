import type { VizTheme } from '../../viz/theme';
import type { PageQueryHandle } from '../../hooks/usePageData';
import type { GraphStyleName } from './graphPresets';
import type { ToolbarMode, ToolbarPosition } from './GraphControls';
import type { TFunction } from 'i18next';
import React from 'react';
import cytoscape from 'cytoscape';
import { X } from 'lucide-react';
import { setPageParam } from '../../utils/pageParams';
import { ChartFrame, LegendEntry, TableColumn } from '../../viz/ChartFrame';
import { formatNumber } from '../../viz/format';
import { GraphData, GraphEdge, GraphNode } from './graphModel';
import { CountryValue } from '../../components/country/CountryValue';
import { BadgeKind, TooltipRow, ControlSwitch } from './graphVisuals';
import { GRAPH_FONT } from './graphPresets';
import { FindableNode, GraphToolbar, GraphViewerState } from './GraphControls';
import { GraphMinimap } from './GraphMinimap';
import { showSummary } from '../widgetSummary';

interface RenderGraphCanvasProps {
  fullscreen: boolean;
  theme: VizTheme;
  selectionName: string;
  rangeControl: JSX.Element;
  chips: JSX.Element;
  title: string;
  t: TFunction<'translation', undefined>;
  selectedValue: string;
  inspect: (value: string) => void;
  buttonStyle: React.CSSProperties;
  graph: GraphData;
  lookup: { nodes: Map<string, GraphNode>; edges: Map<string, GraphEdge> };
  isolated: Set<string>;
  setIsolateId: React.Dispatch<React.SetStateAction<string>>;
  isolateId: string;
  nodeLabelOf: (id: string) => string;
  hiddenNodeChips: string[];
  showNode: (id: string) => void;
  setHiddenNodes: React.Dispatch<React.SetStateAction<string[]>>;
  expandNote: string;
  setTooltip: React.Dispatch<React.SetStateAction<{ x: number; y: number; title: string; sub?: string; badge?: string; rows: TooltipRow[] }>>;
  setContainer: React.Dispatch<React.SetStateAction<HTMLDivElement>>;
  editMode: boolean;
  tbMode: ToolbarMode;
  tbPosition: ToolbarPosition;
  viewer: GraphViewerState;
  changeViewer: (patch: Partial<GraphViewerState>) => void;
  cyRef: React.MutableRefObject<cytoscape.Core>;
  load: (force?: boolean) => Promise<void>;
  setFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  hideMode: boolean;
  setHideMode: React.Dispatch<React.SetStateAction<boolean>>;
  minimapOn: boolean;
  setMinimapOn: React.Dispatch<React.SetStateAction<boolean>>;
  switches: ControlSwitch[];
  params: { [x: string]: string };
  findable: FindableNode[];
  findNode: (id: string) => void;
  initialViewer: GraphViewerState;
  props: Record<string, any>;
  cyVersion: number;
  pills: { id: string; x: number; y: number; value: string }[];
  badgeKind: BadgeKind;
  card: JSX.Element;
  tooltip: { x: number; y: number; title: string; sub?: string; badge?: string; rows: TooltipRow[] };
  preset: GraphStyleName;
  summary: string;
  legendFilter: boolean;
  legend: LegendEntry[];
  namedQuery: PageQueryHandle;
  loading: boolean;
  error: string;
  drawError: string;
  tableColumns: TableColumn[];
  tableRows: { source: string; target: string; label: string; weight: number }[];
  baseGraph: GraphData;
  maxNodes: number;
}

export function renderGraphCanvas({
  fullscreen,
  theme,
  selectionName,
  rangeControl,
  chips,
  title,
  t,
  selectedValue,
  inspect,
  buttonStyle,
  graph,
  lookup,
  isolated,
  setIsolateId,
  isolateId,
  nodeLabelOf,
  hiddenNodeChips,
  showNode,
  setHiddenNodes,
  expandNote,
  setTooltip,
  setContainer,
  editMode,
  tbMode,
  tbPosition,
  viewer,
  changeViewer,
  cyRef,
  load,
  setFullscreen,
  hideMode,
  setHideMode,
  minimapOn,
  setMinimapOn,
  switches,
  params,
  findable,
  findNode,
  initialViewer,
  props,
  cyVersion,
  pills,
  badgeKind,
  card,
  tooltip,
  preset,
  summary,
  legendFilter,
  legend,
  namedQuery,
  loading,
  error,
  drawError,
  tableColumns,
  tableRows,
  baseGraph,
  maxNodes
}: RenderGraphCanvasProps) {
  const body = (
    <div
      className="apb-graph"
      data-graph-fullscreen={fullscreen ? 'true' : undefined}
      style={
        fullscreen
          ? { position: 'fixed', inset: 0, zIndex: 1000, background: theme.surface, padding: 12, display: 'flex', flexDirection: 'column' }
          : { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }
      }
    >
      {(fullscreen || selectionName || (rangeControl && !chips)) && (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 6, flexWrap: 'wrap' }}>
          {fullscreen && <strong style={{ marginRight: 'auto', color: theme.ink.primary }}>{title || 'Graph'}</strong>}
          {selectionName && (
            <select
              aria-label={t('widget.graph.inspect')}
              value={selectedValue}
              onChange={e => inspect(e.target.value)}
              style={{ ...buttonStyle, marginRight: 'auto', maxWidth: '65%' }}
            >
              <option value="">{t('widget.graph.inspect')}</option>
              <optgroup label={t('widget.graph.nodes')}>
                {graph.nodes.map(n => (
                  <option key={'node:' + n.id} value={'node:' + n.id}>
                    {n.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t('widget.graph.evidenceRows')}>
                {graph.edges.map(e => (
                  <option key={'edge:' + e.id} value={'edge:' + e.id}>
                    {lookup.nodes.get(e.source)?.label || e.source} → {lookup.nodes.get(e.target)?.label || e.target} · {e.label || e.id}
                  </option>
                ))}
              </optgroup>
            </select>
          )}
          {rangeControl && !chips && rangeControl}
        </div>
      )}
      {chips}
      {isolated && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, paddingBottom: 4, fontSize: '11px', color: theme.ink.secondary }}>
          <button
            type="button"
            onClick={() => setIsolateId('')}
            data-graph-isolated={isolateId}
            title={t('widget.graph.showWhole', { defaultValue: 'Show everything again' })}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              border: `1px solid ${theme.grid}`,
              background: 'transparent',
              color: theme.ink.primary,
              borderRadius: 999,
              padding: '1px 8px',
              fontSize: '11px',
              cursor: 'pointer'
            }}
          >
            <span>
              {t('widget.graph.isolated', {
                defaultValue: 'Only the neighbourhood of {{label}}',
                label: lookup.nodes.get(isolateId)?.attrs?.title || nodeLabelOf(isolateId)
              })}
            </span>
            <X size={11} aria-hidden />
          </button>
        </div>
      )}
      {hiddenNodeChips.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, paddingBottom: 4, fontSize: '11px', color: theme.ink.secondary }}>
          <span>{t('widget.graph.hidden', { defaultValue: 'Hidden:' })}</span>
          {hiddenNodeChips.map(id => (
            <button
              key={id}
              type="button"
              onClick={() => showNode(id)}
              title={t('widget.graph.showNode', { defaultValue: 'Show again' })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
                border: `1px solid ${theme.grid}`,
                background: 'transparent',
                color: theme.ink.primary,
                borderRadius: 999,
                padding: '1px 6px',
                fontSize: '11px',
                cursor: 'pointer',
                maxWidth: 180
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nodeLabelOf(id)}</span>
              <X size={11} aria-hidden />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setHiddenNodes([])}
            style={{
              border: 'none',
              background: 'transparent',
              color: theme.ink.secondary,
              textDecoration: 'underline',
              fontSize: '11px',
              cursor: 'pointer',
              padding: '1px 4px'
            }}
          >
            {t('widget.graph.showAll', { defaultValue: 'Show all' })}
          </button>
        </div>
      )}
      {expandNote && (
        <div role="status" style={{ fontSize: 11, color: theme.ink.secondary, paddingBottom: 4 }}>
          {expandNote}
        </div>
      )}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex' }} onMouseLeave={() => setTooltip(null)}>
          <div ref={setContainer} style={{ flex: 1, minHeight: 120, borderRadius: 'var(--apb-radius-sm)', background: theme.surface }} />
          {!editMode && (
            <GraphToolbar
              theme={theme}
              mode={tbMode}
              position={tbPosition}
              state={viewer}
              onChange={changeViewer}
              onZoom={factor => {
                const c = cyRef.current;
                if (c) c.zoom({ level: c.zoom() * factor, renderedPosition: { x: c.width() / 2, y: c.height() / 2 } });
              }}
              onFit={() => cyRef.current?.fit(cyRef.current.elements(':visible'), 20)}
              onReload={() => load(true)}
              fullscreen={fullscreen}
              onFullscreen={() => setFullscreen(v => !v)}
              hideMode={hideMode}
              onHideMode={() => setHideMode(v => !v)}
              minimap={minimapOn}
              onMinimap={() => setMinimapOn(v => !v)}
              switches={switches}
              switchValue={p => params[p] || ''}
              onSwitch={(p, value) => setPageParam(p, value)}
              nodes={findable}
              onFind={findNode}
              configuredMaxEdges={initialViewer.maxEdges}
              edgeCaptions={!!(props.edgeLabelField || props.weightField)}
            />
          )}
          {!editMode && minimapOn && tbMode === 'full' && (
            <GraphMinimap cy={cyRef.current} theme={theme} version={cyVersion} corner={tbPosition === 'bottom-right' ? 'bottom-left' : 'bottom-right'} />
          )}
          {pills.map(p => (
            <div
              key={p.id}
              className="apb-graph-pill"
              data-node-pill={p.id}
              style={{
                position: 'absolute',
                left: p.x,
                top: p.y,
                transform: 'translateX(-50%)',
                pointerEvents: 'none',
                zIndex: 4,
                fontSize: 11,
                fontFamily: GRAPH_FONT,
                borderRadius: 999,
                boxShadow: `0 0 0 1px ${theme.grid}, 0 1px 3px rgba(16,24,40,.10)`
              }}
            >
              {badgeKind === 'flag' ? (
                <CountryValue value={p.value} showCode={false} />
              ) : (
                <span className="apb-country">
                  <span className="apb-country-name">{p.value}</span>
                </span>
              )}
            </div>
          ))}
          {card}
          {tooltip && (
            <div
              role="tooltip"
              className="apb-graph-tooltip"
              style={{
                position: 'absolute',
                left: tooltip.x + 14,
                top: tooltip.y + 14,
                pointerEvents: 'none',
                zIndex: 5,
                maxWidth: 280,
                background: theme.surface,
                color: theme.ink.primary,
                border: `1px solid ${theme.grid}`,
                borderRadius: 'var(--apb-radius-sm)',
                boxShadow: preset === 'classic' ? '0 4px 14px rgba(0,0,0,.14)' : '0 6px 20px rgba(16,24,40,.12)',
                padding: preset === 'classic' ? '6px 8px' : '8px 10px',
                fontSize: 12,
                ...(preset === 'classic' ? {} : { fontFamily: GRAPH_FONT, minWidth: 160 })
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: tooltip.sub ? 0 : 2 }}>{tooltip.title}</div>
              {(tooltip.sub || tooltip.badge) && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                    color: theme.ink.muted,
                    fontSize: 11,
                    marginTop: 2,
                    marginBottom: 6,
                    paddingBottom: 6,
                    borderBottom: `1px solid ${theme.grid}`
                  }}
                >
                  {tooltip.sub && <span>{tooltip.sub}</span>}
                  {tooltip.badge &&
                    (badgeKind === 'flag' ? (
                      <CountryValue value={tooltip.badge} showCode={false} />
                    ) : (
                      <span className="apb-country">
                        <span className="apb-country-name">{tooltip.badge}</span>
                      </span>
                    ))}
                </div>
              )}
              {tooltip.rows.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: 12, justifyContent: 'space-between', lineHeight: preset === 'classic' ? undefined : '18px' }}>
                  <span style={{ color: theme.ink.secondary }}>{r.label}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{r.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <ChartFrame
      theme={theme}
      title={title || 'Graph'}
      showSummary={showSummary(props)}
      summary={summary}
      legend={legendFilter ? [] : legend}
      loading={props.queryName ? namedQuery.loading : loading}
      error={(props.queryName ? (!namedQuery.exists ? t('workbench.bindingMissing') : namedQuery.error) : error) || drawError}
      empty={graph.nodes.length === 0}
      emptyText={t('widget.graph.noRelations', { defaultValue: 'No relations in the data' })}
      tableColumns={tableColumns}
      tableRows={tableRows}
      truncatedNote={
        baseGraph.truncated || namedQuery.truncated
          ? t('widget.graph.incomplete', {
              defaultValue: 'Limited view: {{n}} nodes, {{edges}} edges delivered. Omitted rows are unavailable in this view.',
              n: formatNumber(maxNodes, 0),
              edges: formatNumber(graph.totalEdges, 0)
            })
          : undefined
      }
    >
      {body}
    </ChartFrame>
  );
}
