import { isOn } from './graphViewOptions';
import { EMPTY_SET } from './useGraphExpansion';
export { tunedLayout, runGraphLayout } from './graphLayout';
export type { LayoutTuning } from './graphLayout';
import { renderGraphCanvas } from './renderGraphCanvas';
import { useGraphRows } from './useGraphRows';
import { useGraphModel } from './useGraphModel';
import { useGraphViewerState } from './useGraphViewerState';
import { useGraphExpansion } from './useGraphExpansion';
import { useGraphAppearance } from './useGraphAppearance';
import { useGraphCanvas } from './useGraphCanvas';
import { useGraphElementUpdates } from './useGraphElementUpdates';
import { useGraphDateControls, localDay } from './useGraphDateControls';
import { useGraphOutcomes } from './useGraphOutcomes';
import { GraphLegendChips } from './GraphLegendChips';
import { GraphNodeCardHost } from './GraphNodeCardHost';
import { expandGraphNode } from './expandGraphNode';
import { graphEdgeTable, graphFindableNodes, graphLegendEntries, graphSubtitle } from './graphFrameContent';
import { useMappingItems } from '../../services/mappingListCache';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Core } from 'cytoscape';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { setPageParam } from '../../utils/pageParams';
import { graphSelectionScope, graphNodeSelection } from './graphSelection';
import { usePageQuery } from '../../hooks/usePageData';
import { useVizTheme } from '../../viz/useVizTheme';
import { LegendEntry } from '../../viz/ChartFrame';
import { MARKS } from '../../viz/theme';
import { GraphNode } from './graphModel';
import { useIconLibraryVersion } from '../../icons/iconLibrary';
import { iconSetName } from '../../icons/builtinIcons';
import { TooltipRow, isoDate, parseFieldList } from './graphVisuals';
import { graphStyleName } from './graphPresets';
import { FindableNode } from './GraphControls';
import { RangePicker } from '../../viz/RangePicker';
import { neighbourhoodOf, parseNodeActions } from './graphNodeActions';
import { useOptionalNavigate } from '../../hooks/useOptionalNavigate';

/**
 * Graph view of relations between records from an SQL edge list or an AGE (Cypher) result, rendered by cytoscape with
 * colours and marks from the shared chart system: node groups get fixed categorical slots, edge strength a single-hue
 * ramp unless an edge colour column maps values. A node click sets the page selection (optionally a page parameter),
 * and nodes can be hidden per type via the legend or one by one.
 */

export const GraphComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const navigate = useOptionalNavigate();
  const props = component.properties || {};

  const groupReferences = useMappingItems(String(props.groupReferenceListId || ''));
  const iconItems = useMappingItems(String(props.iconListId || ''));
  const edgeColorItems = useMappingItems(String(props.edgeColorListId || ''));
  const iconVersion = useIconLibraryVersion();
  const format = (props.format as string) || 'edges';
  const sourceField = (props.sourceField as string) || 'source';
  const targetField = (props.targetField as string) || 'target';
  const maxNodes = Math.max(2, Math.min(5000, parseInt(String(props.maxNodes || '300'), 10) || 300));
  const configuredStyle = graphStyleName(props.graphStyle);
  const iconSet = iconSetName(props.iconSet);
  const datasetId = (component as any).dataset;

  const namedQuery = usePageQuery(String(props.queryName || ''));
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const lastStatementRef = useRef<string | null>(null);
  const loadEpoch = useRef(0);
  const selectionName = /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(String(props.selectionName || '')) ? String(props.selectionName) : '';
  const selectionScope = useMemo(() => graphSelectionScope(component.id, selectionName), [component.id, selectionName]);
  const [selectedValue, setSelectedValue] = useState('');
  const legendToggle = String(props.legendToggle ?? 'true') !== 'false';
  // Legend chips that filter types and outcomes (default: as the former legendToggle)
  const legendFilter = isOn(props.legendFilter, legendToggle);
  const [hiddenGroups, setHiddenGroups] = useState<ReadonlySet<string>>(() => new Set());
  const [hiddenNodes, setHiddenNodes] = useState<string[]>([]);
  const [hideMode, setHideMode] = useState(false);
  // The tap handler lives inside the cytoscape instance; refs keep it current without re-creating the graph
  const hideModeRef = useRef(false);
  hideModeRef.current = hideMode;
  const [hiddenOutcomes, setHiddenOutcomes] = useState<ReadonlySet<string>>(() => new Set());
  const visibilityRef = useRef({ groups: hiddenGroups, nodes: new Set<string>(), edges: EMPTY_SET as ReadonlySet<string> });

  // Page parameters this tile reads (date range, switches, focus) - re-read when one changes
  const [paramTick, setParamTick] = useState(0);
  useEffect(() => {
    const bump = () => setParamTick(n => n + 1);
    document.addEventListener('page-param-changed', bump);
    document.addEventListener('row-selected', bump);
    return () => {
      document.removeEventListener('page-param-changed', bump);
      document.removeEventListener('row-selected', bump);
    };
  }, []);

  // ------------------------------------------------------------------ Data

  const { namedRows, load } = useGraphRows({
    loadEpoch,
    editMode,
    props,
    datasetId,
    setRows,
    setError,
    t,
    lastStatementRef,
    setLoading,
    namedQuery
  });

  /** Node values the looks read (icon, badge, highlight): column per side. */
  const { layoutName, preset, presetRef, rawGraph, bundleTypes, bundleConfig, typeLabel, focus, buildGraph } = useGraphModel({
    props,
    format,
    maxNodes,
    sourceField,
    targetField,
    paramTick,
    groupReferences,
    t,
    namedRows,
    rows,
    editMode,
    configuredStyle
  });

  // Viewer state (toolbar): nothing of it is saved into the page
  const { viewer, viewerRef, setCyVersion, tbPosition, fullscreen, tbMode, changeViewer, setFullscreen, minimapOn, setMinimapOn, initialViewer, cyVersion } =
    useGraphViewerState({
      props,
      layoutName,
      preset,
      presetRef
    });

  const {
    graph,
    setExpandNote,
    graphRef,
    expandCap,
    setExpansion,
    baseGraph,
    closedBase,
    openBundleRef,
    lookupRef,
    groupReferencesRef,
    openBundle,
    lookup,
    expandNote
  } = useGraphExpansion({
    rawGraph,
    viewer,
    bundleTypes,
    bundleConfig,
    props,
    maxNodes,
    groupReferences
  });
  const { looksRef, styleRef, looks, styleOptions, edgeOrder, edgeColors, groups, groupColor, badgeKind } = useGraphAppearance({
    graph,
    groupReferences,
    props,
    theme,
    preset,
    iconItems,
    typeLabel,
    t,
    layoutName,
    viewer,
    focus,
    iconSet,
    edgeColorItems,
    iconVersion
  });

  // ------------------------------------------------------------------ Tooltips

  const nodeTips = useMemo(() => parseFieldList(props.nodeTooltipFields), [props.nodeTooltipFields]);
  const edgeTips = useMemo(() => parseFieldList(props.edgeTooltipFields), [props.edgeTooltipFields]);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; title: string; sub?: string; badge?: string; rows: TooltipRow[] } | null>(null);
  // Country (or text) pill under the hovered and the selected node - styles outline, solid and card
  const [pills, setPills] = useState<Array<{ id: string; x: number; y: number; value: string }>>([]);
  const pillRef = useRef({ hover: '', selected: '' });
  const tipsRef = useRef({ nodeTips, edgeTips });
  tipsRef.current = { nodeTips, edgeTips };

  // ------------------------------------------------------------------ Node card (click)

  const nodeActions = useMemo(() => parseNodeActions(props.nodeActions), [props.nodeActions]);
  const detailTips = useMemo(() => parseFieldList(props.nodeDetailFields), [props.nodeDetailFields]);
  const cardOn = nodeActions.length > 0 || detailTips.length > 0 || isOn(props.nodeCard, false);
  const cardOnRef = useRef(cardOn);
  cardOnRef.current = cardOn;
  const [cardId, setCardId] = useState('');
  // "only its neighbourhood": everything else is hidden (positions stay), one chip brings it back
  const [isolateId, setIsolateId] = useState('');

  // ------------------------------------------------------------------ Expand

  const expandRef = useRef<(node: GraphNode) => void>(() => undefined);
  expandRef.current = (node: GraphNode) =>
    expandGraphNode(node, { editMode, props, datasetId, t, setExpandNote, buildGraph, graphRef, expandCap, setExpansion });

  // ------------------------------------------------------------------ Drawing

  // The container's size: cytoscape measures it while building and its layouts
  // divide by it. A container without a size (a hidden tab, a panel still
  // opening, a frame that has not been laid out yet) is waited for.
  const { layoutKeyRef, drawError } = useGraphCanvas({
    container,
    baseGraph,
    closedBase,
    graphRef,
    looksRef,
    cyRef,
    theme,
    styleRef,
    t,
    viewerRef,
    layoutName,
    selectionName,
    selectionScope,
    component,
    props,
    hideModeRef,
    setHiddenNodes,
    setTooltip,
    openBundleRef,
    lookupRef,
    cardOnRef,
    setCardId,
    expandRef,
    presetRef,
    groupReferencesRef,
    setPills,
    pillRef,
    tipsRef,
    visibilityRef,
    setCyVersion,
    changeViewer
  });

  // Expansions and opened bundles: new elements join the live drawing around the node they hang on (an opened
  // bundle's members around the place the bundle had) - no new layout run. A bundle that opened leaves the drawing.
  const { findNode } = useGraphElementUpdates({
    cyRef,
    graph,
    viewerRef,
    setHiddenNodes,
    graphRef,
    openBundle,
    looks,
    theme,
    styleOptions,
    viewer,
    layoutKeyRef,
    visibilityRef,
    hiddenGroups,
    hiddenNodes,
    hiddenOutcomes,
    legendFilter,
    isolateId,
    changeViewer
  });

  const toggleGroup = useCallback((group: string) => {
    setHiddenGroups(prev => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  }, []);
  const showNode = (id: string) => setHiddenNodes(prev => prev.filter(n => n !== id));
  const nodeLabelOf = (id: string) => lookup.nodes.get(id)?.label || id;
  // Chips only for nodes the current data still contains
  const hiddenNodeChips = hiddenNodes.filter(id => lookup.nodes.has(id));

  const inspect = (value: string) => {
    const node = value.startsWith('node:') ? lookup.nodes.get(value.slice(5)) : null;
    const edge = value.startsWith('edge:') ? lookup.edges.get(value.slice(5)) : null;
    if (node) {
      setSelectedValue(value);
      selectionScope.select(graphNodeSelection(node, props.edgeMode === 'evidence'));
    }
    if (edge) {
      setSelectedValue(value);
      selectionScope.select({ ...edge.data, edgeId: edge.id, source: edge.source, target: edge.target, selectionKind: 'edge' });
    }
  };
  useEffect(() => {
    setSelectedValue('');
    selectionScope.clear();
    return () => selectionScope.clear();
  }, [baseGraph, selectionScope]);

  // ------------------------------------------------------------------ Date range and switches (page parameters)

  const { fromParam, toParam, rangeStart, rangeEnd, todayEnd, rangeFormat, switches, params } = useGraphDateControls({
    props,
    paramTick,
    editMode
  });

  // ------------------------------------------------------------------ Legend: chips that filter types and outcomes

  const { typeCounts, outcomes, hiddenEdgeIds } = useGraphOutcomes({
    graph,
    edgeOrder,
    edgeColorItems,
    edgeColorField: props.edgeColorField,
    hiddenOutcomes
  });
  // "only its neighbourhood": every node outside the clicked one's closed neighbourhood is hidden as well
  const isolated = isolateId && lookup.nodes.has(isolateId) ? neighbourhoodOf(isolateId, graph.edges) : null;
  const hiddenIds = new Set(hiddenNodes);
  if (isolated)
    graph.nodes.forEach(n => {
      if (!isolated.has(n.id)) hiddenIds.add(n.id);
    });
  visibilityRef.current = { groups: legendFilter ? hiddenGroups : EMPTY_SET, nodes: hiddenIds, edges: legendFilter ? hiddenEdgeIds : EMPTY_SET };
  // One range control; with the legend chips it closes their row on the right
  const rangeControl =
    fromParam && toParam ? (
      <RangePicker
        theme={theme}
        from={rangeStart ?? NaN}
        to={rangeEnd ?? NaN}
        anchor={todayEnd}
        formatDate={ms => rangeFormat.format(ms)}
        toInput={ms => isoDate(new Date(ms))}
        fromInput={(text, end) => localDay(text, end ? 1 : 0)}
        onChange={(from, to) => {
          setPageParam(fromParam, isoDate(new Date(from)));
          setPageParam(toParam, isoDate(new Date(to - 1)));
        }}
      />
    ) : null;
  const chips =
    legendFilter && (groups.length > 0 || outcomes.length > 0) ? (
      <GraphLegendChips
        theme={theme}
        t={t}
        groups={groups}
        hiddenGroups={hiddenGroups}
        toggleGroup={toggleGroup}
        preset={preset}
        groupColor={groupColor}
        typeLabel={typeLabel}
        typeCounts={typeCounts}
        outcomes={outcomes}
        hiddenOutcomes={hiddenOutcomes}
        setHiddenOutcomes={setHiddenOutcomes}
        edgeColors={edgeColors}
        edgeOrder={edgeOrder}
        edgeColorItems={edgeColorItems}
        rangeControl={rangeControl}
      />
    ) : null;

  const findable = useMemo<FindableNode[]>(
    () => graphFindableNodes(graph.nodes, groupColor, typeLabel, preset, theme),
    // legendTone follows preset and theme
    [graph.nodes, groupColor, typeLabel, preset, theme.mode]
  );

  // ------------------------------------------------------------------ Frame

  const legend: LegendEntry[] = useMemo(
    () =>
      graphLegendEntries({
        groups,
        groupColor,
        groupReferences,
        t,
        edgeColorField: props.edgeColorField,
        edges: graph.edges,
        edgeColors,
        edgeOrder,
        edgeColorItems,
        preset,
        theme,
        typeCounts
      }),
    [groups, groupColor, groupReferences, t, props.edgeColorField, graph.edges, edgeColors, edgeOrder, edgeColorItems, preset, theme.mode, typeCounts]
  );
  const { columns: tableColumns, rows: tableRows } = graphEdgeTable(graph, t);

  const title = resolveI18n(component.content, t);
  const summary = graphSubtitle(graph, groups, t);

  const buttonStyle: React.CSSProperties = {
    border: `1px solid ${theme.grid}`,
    background: 'transparent',
    color: theme.ink.secondary,
    borderRadius: 'var(--apb-radius-sm)',
    padding: '4px 6px',
    cursor: 'pointer',
    minHeight: MARKS.hitTarget
  };

  // The node card of the clicked node (gone with the node when the data changes)
  const cardNode = cardOn && cardId ? lookup.nodes.get(cardId) : undefined;
  const card = cardNode ? (
    <GraphNodeCardHost
      node={cardNode}
      theme={theme}
      t={t}
      typeLabel={typeLabel}
      badgeValue={looks.nodes.get(cardNode.id)?.badge || ''}
      badgeKind={badgeKind}
      detailTips={detailTips}
      nodeTips={nodeTips}
      nodeActions={nodeActions}
      navigate={navigate}
      tbPosition={tbPosition}
      setIsolateId={setIsolateId}
      setHiddenNodes={setHiddenNodes}
      setCardId={setCardId}
    />
  ) : null;

  return renderGraphCanvas({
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
  });
};

export default GraphComponent;
