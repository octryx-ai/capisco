import type { FieldSpec } from './graphVisuals';
import type { MappingItemDto } from '../../services/MappingListService';
import type { GraphStyleName } from './graphPresets';
import type { VizTheme } from '../../viz/theme';
import type { TFunc } from '../../../utils/translateFunction';
import type { ContainerComponent } from '../../types/component';
import { graphGroupReference } from './graphGroups';
import React, { useEffect, useRef, useState } from 'react';
import cytoscape, { Core, ElementDefinition } from 'cytoscape';
import { resolveI18n } from '../../utils/textResolve';
import { setPageParam } from '../../utils/pageParams';
import { graphNodeSelection } from './graphSelection';
import { GraphData, GraphEdge, GraphNode, nodeCaption } from './graphModel';
import { GRAPH_HIDDEN_CLASS, applyGraphVisibility } from './graphVisibility';
import { TooltipRow, tooltipRows } from './graphVisuals';
import {
  GRAPH_BUNDLE_CLASS,
  GRAPH_DIM_CLASS,
  GRAPH_FOCUS_CLASS,
  GRAPH_GLOW_CLASS,
  GRAPH_ICON_CLASS,
  GRAPH_IMAGE_CLASS,
  GRAPH_NEAR_CLASS,
  GRAPH_STATUS_CLASS,
  graphStylesheet,
  type GraphStyleOptions
} from './graphStyle';
import { GraphViewerState } from './GraphControls';
import { isBundleId } from './graphBundles';
import { runGraphLayout } from './graphLayout';
import { readableGrowth } from './graphReadableFit';
import type { ElementLook } from './graphElementLook';

interface UseGraphCanvasOptions {
  container: HTMLDivElement;
  baseGraph: GraphData;
  closedBase: GraphData;
  graphRef: React.MutableRefObject<GraphData>;
  looksRef: React.MutableRefObject<{ nodes: Map<string, ElementLook>; edges: Map<string, ElementLook> }>;
  cyRef: React.MutableRefObject<cytoscape.Core>;
  theme: VizTheme;
  styleRef: React.MutableRefObject<GraphStyleOptions>;
  t: TFunc;
  viewerRef: React.MutableRefObject<GraphViewerState>;
  layoutName: string;
  selectionName: string;
  selectionScope: { select(row: Record<string, unknown>): void; clear(): void };
  component: ContainerComponent;
  props: Record<string, any>;
  hideModeRef: React.MutableRefObject<boolean>;
  setHiddenNodes: React.Dispatch<React.SetStateAction<string[]>>;
  setTooltip: React.Dispatch<React.SetStateAction<{ x: number; y: number; title: string; sub?: string; badge?: string; rows: TooltipRow[] }>>;
  openBundleRef: React.MutableRefObject<(id: string) => void>;
  lookupRef: React.MutableRefObject<{ nodes: Map<string, GraphNode>; edges: Map<string, GraphEdge> }>;
  cardOnRef: React.MutableRefObject<boolean>;
  setCardId: React.Dispatch<React.SetStateAction<string>>;
  expandRef: React.MutableRefObject<(node: GraphNode) => void>;
  presetRef: React.MutableRefObject<GraphStyleName>;
  groupReferencesRef: React.MutableRefObject<MappingItemDto[]>;
  setPills: React.Dispatch<React.SetStateAction<{ id: string; x: number; y: number; value: string }[]>>;
  pillRef: React.MutableRefObject<{ hover: string; selected: string }>;
  tipsRef: React.MutableRefObject<{ nodeTips: FieldSpec[]; edgeTips: FieldSpec[] }>;
  visibilityRef: React.MutableRefObject<{ groups: ReadonlySet<string>; nodes: Set<string>; edges: ReadonlySet<string> }>;
  setCyVersion: React.Dispatch<React.SetStateAction<number>>;
  changeViewer: (patch: Partial<GraphViewerState>) => void;
}

export function useGraphCanvas({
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
}: UseGraphCanvasOptions) {
  const [containerSized, setContainerSized] = useState(false);
  useEffect(() => {
    setContainerSized(false);
    if (!container) return;
    // Without ResizeObserver there is no way to be told - draw as before.
    if (typeof ResizeObserver === 'undefined') {
      setContainerSized(true);
      return;
    }
    // Latched: once drawn, a container that is hidden later (tab switch) keeps
    // its drawing; cy.resize() catches up when it is shown again.
    const check = () => {
      if (container.clientWidth > 0 && container.clientHeight > 0) setContainerSized(true);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);
  // A drawing failure belongs to the data it failed on: new data tries again.
  // (Kept out of the effect's dependencies - the frame shows the error in place
  // of the container, so clearing it there would retry in a loop.)
  const [drawFailure, setDrawFailure] = useState<{ graph: GraphData; message: string } | null>(null);
  const drawError = drawFailure && drawFailure.graph === baseGraph ? drawFailure.message : null;
  const layoutKeyRef = useRef('');

  useEffect(() => {
    // Nothing to draw (the frame shows its empty text) or nowhere to draw yet.
    if (!container || !containerSized || closedBase.nodes.length === 0) return;
    const current = graphRef.current;
    const look = looksRef.current;
    const elementOf = (kind: 'nodes' | 'edges', id: string) => look[kind].get(id);
    const classesOf = (l?: ElementLook) =>
      [
        l?.image ? GRAPH_IMAGE_CLASS : '',
        l?.icon ? GRAPH_ICON_CLASS : '',
        l?.focus ? GRAPH_FOCUS_CLASS : '',
        l?.glow ? GRAPH_GLOW_CLASS : '',
        l?.status ? GRAPH_STATUS_CLASS : '',
        l?.bundle ? GRAPH_BUNDLE_CLASS : ''
      ]
        .filter(Boolean)
        .join(' ');

    const elements: ElementDefinition[] = [
      ...current.nodes.map(n => ({
        data: {
          id: n.id,
          label: nodeCaption(n),
          group: n.group || '',
          degree: n.degree,
          ...(n.bundle ? { bundleMembers: n.bundle.members } : {}),
          ...(elementOf('nodes', n.id)?.data || {})
        },
        classes: classesOf(elementOf('nodes', n.id)),
        ...(n.bundle ? { selectable: false } : {})
      })),
      ...current.edges.map(e => ({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          weight: e.weight ?? 1,
          lineStyle: e.lineStyle || 'solid',
          ...(elementOf('edges', e.id)?.data || {})
        }
      }))
    ];

    cyRef.current?.destroy();
    cyRef.current = null;
    const manyNodes = current.nodes.length > 300;
    let cy: Core;
    try {
      cy = cytoscape({
        container,
        elements,
        style: graphStylesheet(theme, styleRef.current) as any,
        // The real layout runs below, where a failure can be caught: inside the
        // constructor a throwing layout (seen live with cose: "Cannot read
        // properties of undefined (reading 'w')") took the whole tile down.
        layout: { name: 'preset' },
        minZoom: 0.2,
        maxZoom: 4,
        wheelSensitivity: 0.2,
        // 500+ nodes: draw a cached picture while panning/zooming
        ...(manyNodes ? { hideEdgesOnViewport: true, textureOnViewport: true } : {})
      });
    } catch (e) {
      setDrawFailure({ graph: baseGraph, message: t('editor.tileFailed', { defaultValue: 'This tile could not be drawn' }) });
      console.error('[Graph] cytoscape could not be created', e);
      return;
    }
    const v = viewerRef.current;
    runGraphLayout(cy, v.layout === 'manual' ? layoutName : v.layout, { distance: v.distance, spread: v.spread, nodes: current.nodes.length });
    layoutKeyRef.current = `${v.layout}|${v.distance}|${v.spread}`;

    const select = (row: Record<string, unknown>) => {
      if (selectionName) {
        selectionScope.select(row);
      } else {
        (window as any).capiscoSelectedRow = row;
        (window as any).capiscoSelectedRowOwner = component.id;
        document.dispatchEvent(new CustomEvent('row-selected', { detail: { data: row, componentId: component.id } }));
      }
      if (props.selectionParam) {
        const field = String(props.selectionParamField || 'nodeId');
        setPageParam(String(props.selectionParam), row[field] ?? '');
      }
    };
    cy.on('tap', 'node', evt => {
      if (hideModeRef.current) {
        const id = evt.target.id();
        if (typeof evt.target.unselect === 'function') evt.target.unselect();
        setHiddenNodes(prev => (prev.includes(id) ? prev : [...prev, id]));
        return;
      }
      // A bundle opens: its members are laid around it
      if (isBundleId(evt.target.id())) {
        setTooltip(null);
        openBundleRef.current(evt.target.id());
        return;
      }
      const node = lookupRef.current.nodes.get(evt.target.id());
      if (node) select(graphNodeSelection(node, props.edgeMode === 'evidence'));
      if (node && cardOnRef.current) {
        setTooltip(null);
        setCardId(node.id);
      }
    });
    // A click on the empty canvas closes the node card
    cy.on('tap', evt => {
      if (evt.target === cy) setCardId('');
    });
    cy.on('tap', 'edge', evt => {
      const edge = lookupRef.current.edges.get(evt.target.id());
      if (edge) select({ ...edge.data, edgeId: edge.id, source: edge.source, target: edge.target, selectionKind: 'edge' });
    });
    cy.on('dbltap', 'node', evt => {
      if (isBundleId(evt.target.id())) {
        openBundleRef.current(evt.target.id());
        return;
      }
      const node = lookupRef.current.nodes.get(evt.target.id());
      if (node) void expandRef.current(node);
    });
    const tip = (evt: any, title: string, rows: TooltipRow[], sub?: string, badge?: string) => {
      if (rows.length === 0) return;
      let p = evt.renderedPosition || evt.target.renderedPosition?.() || { x: 0, y: 0 };
      const styled = presetRef.current !== 'classic';
      // Styles: beside the node, not on top of it (its caption and country pill stay readable)
      if (styled && badge !== undefined && typeof evt.target.renderedPosition === 'function' && typeof evt.target.renderedWidth === 'function') {
        const c = evt.target.renderedPosition();
        p = { x: c.x + evt.target.renderedWidth() / 2 - 4, y: c.y - 30 };
      }
      setTooltip({ x: p.x, y: p.y, title, rows, sub: styled ? sub : undefined, badge: styled ? badge || undefined : undefined });
    };
    const typeLabel = (group?: string) => {
      if (!group) return '';
      const reference = graphGroupReference(group, groupReferencesRef.current);
      return reference.controlled ? resolveI18n(reference.label, t) : group;
    };
    const BUNDLE_TIP_ROWS = 8;
    const placePills = () => {
      if (presetRef.current === 'classic') {
        setPills(prev => (prev.length ? [] : prev));
        return;
      }
      const ids = Array.from(new Set([pillRef.current.selected, pillRef.current.hover].filter(Boolean)));
      const zoom = typeof cy.zoom === 'function' ? cy.zoom() : 1;
      const next = ids.flatMap(id => {
        const el: any = cy.getElementById(id);
        const badge = looksRef.current.nodes.get(id)?.badge;
        if (!badge || !el || typeof el.renderedPosition !== 'function' || el.empty?.() || el.hasClass?.(GRAPH_HIDDEN_CLASS)) return [];
        const p = el.renderedPosition();
        const caption = presetRef.current === 'card' || !styleRef.current.nodeLabels ? 0 : 17 * zoom;
        return [{ id, x: p.x, y: p.y + el.renderedHeight() / 2 + caption + 7, value: badge }];
      });
      setPills(prev => (prev.length === 0 && next.length === 0 ? prev : next));
    };
    const tipLabel = (text: string) => resolveI18n(text, t);
    cy.on('mouseover', 'node', evt => {
      const node = lookupRef.current.nodes.get(evt.target.id());
      // A bundle lists its first members
      if (node?.bundle) {
        const labels = node.bundle.labels;
        const tipRows: TooltipRow[] = labels.slice(0, BUNDLE_TIP_ROWS).map(label => ({ label, value: '' }));
        if (labels.length > BUNDLE_TIP_ROWS)
          tipRows.push({ label: t('widget.graph.bundleMore', { defaultValue: 'and {{count}} more', count: labels.length - BUNDLE_TIP_ROWS }), value: '' });
        tip(
          evt,
          String(looksRef.current.nodes.get(node.id)?.data.label || node.label),
          tipRows,
          t('widget.graph.bundleHint', { defaultValue: 'Click to show them one by one' }),
          ''
        );
        return;
      }
      const tipped = !!node && tipsRef.current.nodeTips.length > 0;
      if (node && tipped) {
        const title = node.attrs?.title || node.label;
        const type = typeLabel(node.group);
        tip(
          evt,
          title,
          tooltipRows(tipsRef.current.nodeTips, node.data, node.side, tipLabel),
          type === title ? undefined : type,
          looksRef.current.nodes.get(node.id)?.badge || ''
        );
      }
      // The tooltip carries the country itself; the pill under the node is for hovering without one
      pillRef.current.hover = tipped ? '' : evt.target.id();
      placePills();
    });
    cy.on('mouseout', 'node', () => {
      pillRef.current.hover = '';
      placePills();
    });
    // Focus mode (styles outline, solid, card): the selection's neighbourhood stays, everything else steps back
    const dimAround = (keep: any) =>
      cy.batch(() => {
        cy.elements().addClass(GRAPH_DIM_CLASS).removeClass(GRAPH_NEAR_CLASS);
        keep.removeClass(GRAPH_DIM_CLASS);
        keep.edges().addClass(GRAPH_NEAR_CLASS);
      });
    cy.on('select', 'node', evt => {
      if (presetRef.current === 'classic') return;
      dimAround(evt.target.closedNeighborhood());
      pillRef.current.selected = evt.target.id();
      placePills();
    });
    cy.on('select', 'edge', evt => {
      if (presetRef.current !== 'classic') dimAround(evt.target.union(evt.target.connectedNodes()));
    });
    cy.on('unselect', () => {
      const selected = cy.$(':selected');
      if (selected.empty()) cy.elements().removeClass(`${GRAPH_DIM_CLASS} ${GRAPH_NEAR_CLASS}`);
      const node = selected.nodes();
      pillRef.current.selected = node.nonempty() ? node[0].id() : '';
      placePills();
    });
    cy.on('pan zoom resize', placePills);
    cy.on('drag', 'node', placePills);
    cy.on('mouseover', 'edge', evt => {
      const edge = lookupRef.current.edges.get(evt.target.id());
      if (!edge || !tipsRef.current.edgeTips.length) return;
      const name = (id: string) => lookupRef.current.nodes.get(id)?.label || id;
      tip(
        evt,
        `${name(edge.source)} → ${name(edge.target)}`,
        tooltipRows(tipsRef.current.edgeTips, edge.data, undefined, tipLabel),
        (edge.colorValues || []).join(', ')
      );
    });
    cy.on('mouseout', 'node, edge', () => setTooltip(null));
    cy.on('pan zoom', () => setTooltip(null));

    applyGraphVisibility(cy, visibilityRef.current.groups, visibilityRef.current.nodes, visibilityRef.current.edges);
    cyRef.current = cy;
    setCyVersion(v => v + 1);
    let firstResize = true;
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            cy.resize();
            if (firstResize) {
              cy.fit(undefined, 20);
              changeViewer({ fitGrowth: readableGrowth(cy.zoom(), current.nodes.length) });
              firstResize = false;
            }
          });
    observer?.observe(container);
    return () => {
      observer?.disconnect();
      cy.destroy();
      selectionScope.clear();
      cyRef.current = null;
    };
  }, [
    container,
    containerSized,
    closedBase,
    theme,
    layoutName,
    component.id,
    selectionName,
    selectionScope,
    props.edgeMode,
    props.selectionParam,
    props.selectionParamField
  ]);

  return {
    layoutKeyRef,
    drawError
  };
}
