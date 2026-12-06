import type { VizTheme } from '../../viz/theme';
import React, { useEffect, useRef } from 'react';
import cytoscape, { ElementDefinition } from 'cytoscape';
import { GraphData, nodeCaption } from './graphModel';
import { applyGraphVisibility } from './graphVisibility';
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

interface UseGraphElementUpdatesOptions {
  cyRef: React.MutableRefObject<cytoscape.Core>;
  graph: GraphData;
  viewerRef: React.MutableRefObject<GraphViewerState>;
  setHiddenNodes: React.Dispatch<React.SetStateAction<string[]>>;
  graphRef: React.MutableRefObject<GraphData>;
  openBundle: (id: string) => void;
  looks: { nodes: Map<string, ElementLook>; edges: Map<string, ElementLook> };
  theme: VizTheme;
  styleOptions: GraphStyleOptions;
  viewer: GraphViewerState;
  layoutKeyRef: React.MutableRefObject<string>;
  visibilityRef: React.MutableRefObject<{ groups: ReadonlySet<string>; nodes: Set<string>; edges: ReadonlySet<string> }>;
  hiddenGroups: ReadonlySet<string>;
  hiddenNodes: string[];
  hiddenOutcomes: ReadonlySet<string>;
  legendFilter: boolean;
  isolateId: string;
  changeViewer: (patch: Partial<GraphViewerState>) => void;
}

export function useGraphElementUpdates({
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
}: UseGraphElementUpdatesOptions) {
  const pendingFindRef = useRef('');
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || typeof (cy as any).getElementById !== 'function') return;
    const wanted = new Set(graph.nodes.map(n => n.id));
    const fromBundle = new Map<string, { x: number; y: number; count: number; index: number; bundle: string }>();
    let removed = false;
    cy.nodes().forEach((el: any) => {
      if (!isBundleId(el.id()) || wanted.has(el.id())) return;
      const at = typeof el.position === 'function' ? el.position() : { x: 0, y: 0 };
      const members: string[] = (typeof el.data === 'function' ? el.data('bundleMembers') : null) || [];
      members.forEach((m, index) => fromBundle.set(m, { x: at.x, y: at.y, count: members.length, index, bundle: el.id() }));
      if (typeof el.remove === 'function') {
        el.remove();
        removed = true;
      }
    });
    // Focus mode around a node that is gone would leave the picture dimmed
    if (removed && typeof (cy as any).elements === 'function') {
      const all: any = cy.elements();
      if (typeof all.removeClass === 'function') all.removeClass(`${GRAPH_DIM_CLASS} ${GRAPH_NEAR_CLASS}`);
    }
    const add: ElementDefinition[] = [];
    const placed = new Map<string, number>();
    // Members of an opened bundle fan out from where the bundle was, away from the neighbour they share
    const fanAngle = new Map<string, number>();
    const fanOf = (memberId: string, origin: { x: number; y: number; bundle: string }) => {
      let angle = fanAngle.get(origin.bundle);
      if (angle === undefined) {
        const edge = graph.edges.find(e => e.source === memberId || e.target === memberId);
        const other: any = edge ? cy.getElementById(edge.source === memberId ? edge.target : edge.source) : null;
        const p = other && typeof other.position === 'function' && other.nonempty() ? other.position() : null;
        angle = p ? Math.atan2(origin.y - p.y, origin.x - p.x) : -Math.PI / 2;
        fanAngle.set(origin.bundle, angle);
      }
      return angle;
    };
    graph.nodes.forEach(n => {
      if (cy.getElementById(n.id).nonempty()) return;
      const data = { id: n.id, label: nodeCaption(n), group: n.group || '', degree: n.degree, ...(n.bundle ? { bundleMembers: n.bundle.members } : {}) };
      const origin = fromBundle.get(n.id);
      if (origin) {
        // Room for a caption per member on the circle; few members on an arc, many on the whole circle
        const radius = Math.max(95, (origin.count * 118) / (2 * Math.PI)) * viewerRef.current.distance;
        const step = Math.min((2 * Math.PI) / origin.count, 118 / radius);
        const away = fanOf(n.id, origin);
        const angle = away + (origin.index - (origin.count - 1) / 2) * step;
        // A full circle is moved outwards so that it does not swallow the shared neighbour
        const shift = step * origin.count >= 2 * Math.PI - 0.01 ? radius * 0.75 : 0;
        const cx = origin.x + shift * Math.cos(away),
          cy0 = origin.y + shift * Math.sin(away);
        add.push({ group: 'nodes', data, position: { x: cx + radius * Math.cos(angle), y: cy0 + radius * Math.sin(angle) } });
        return;
      }
      const anchorEdge = graph.edges.find(
        e => (e.source === n.id && cy.getElementById(e.target).nonempty()) || (e.target === n.id && cy.getElementById(e.source).nonempty())
      );
      const anchorId = anchorEdge ? (anchorEdge.source === n.id ? anchorEdge.target : anchorEdge.source) : '';
      const anchorEl: any = anchorId ? cy.getElementById(anchorId) : null;
      const anchor = anchorEl ? anchorEl.position() : { x: 0, y: 0 };
      // Clear of the anchor's own picture (a glowing node is drawn larger)
      const anchorWidth = anchorEl && typeof anchorEl.width === 'function' ? Number(anchorEl.width()) || 0 : 0;
      const k = (placed.get(anchorId) ?? 0) + 1;
      placed.set(anchorId, k);
      const angle = k * 2.399963; // golden angle: new neighbours never land on each other
      const radius = Math.max(70, anchorWidth * 0.6 + 45) * viewerRef.current.distance + 14 * Math.sqrt(k);
      add.push({
        group: 'nodes',
        data,
        position: { x: anchor.x + radius * Math.cos(angle), y: anchor.y + radius * Math.sin(angle) },
        ...(n.bundle ? { selectable: false } : {})
      });
    });
    graph.edges.forEach(e => {
      if (cy.getElementById(e.id).empty())
        add.push({ group: 'edges', data: { id: e.id, source: e.source, target: e.target, weight: e.weight ?? 1, lineStyle: e.lineStyle || 'solid' } });
    });
    // Elements of a dropped expansion (data reloaded) are rebuilt with the drawing, never left behind
    if (add.length) cy.add(add);
    if (pendingFindRef.current && cy.getElementById(pendingFindRef.current).nonempty()) {
      const id = pendingFindRef.current;
      pendingFindRef.current = '';
      requestAnimationFrame(() => focusInView(id));
    }
  }, [graph]);

  /** Find: select the node, bring it into the middle (opening its bundle first when it sits in one). */
  const focusInView = (id: string) => {
    const cy = cyRef.current as any;
    if (!cy || typeof cy.getElementById !== 'function') return;
    const el = cy.getElementById(id);
    if (!el || (typeof el.empty === 'function' && el.empty())) return;
    setHiddenNodes(prev => prev.filter(n => n !== id));
    if (typeof cy.$ === 'function') cy.$(':selected').unselect();
    if (typeof el.select === 'function') el.select();
    if (typeof cy.animate === 'function') cy.animate({ center: { eles: el }, zoom: Math.max(cy.zoom(), 1.1) }, { duration: 260 });
  };
  const findNode = (id: string) => {
    const host = graphRef.current.nodes.find(n => n.bundle?.members.includes(id));
    if (host) {
      pendingFindRef.current = id;
      openBundle(host.id);
      return;
    }
    focusInView(id);
  };

  // Looks: applied to the live drawing (icons arriving, colours, captions, node size)
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.nodes().forEach((n: any) => {
        const l = looks.nodes.get(n.id());
        if (!l) return;
        if (typeof n.data === 'function') n.data(l.data);
        if (typeof n.toggleClass === 'function') {
          n.toggleClass(GRAPH_IMAGE_CLASS, l.image);
          n.toggleClass(GRAPH_ICON_CLASS, l.icon);
          n.toggleClass(GRAPH_FOCUS_CLASS, l.focus);
          n.toggleClass(GRAPH_GLOW_CLASS, !!l.glow);
          n.toggleClass(GRAPH_STATUS_CLASS, !!l.status);
          n.toggleClass(GRAPH_BUNDLE_CLASS, !!l.bundle);
        }
      });
      if (typeof (cy as any).edges === 'function') {
        cy.edges().forEach((e: any) => {
          const l = looks.edges.get(e.id());
          if (l) e.data(l.data);
        });
      }
    });
  }, [looks, graph]);

  // Display settings: a new stylesheet on the live drawing
  useEffect(() => {
    const cy = cyRef.current as any;
    if (cy && typeof cy.style === 'function') cy.style(graphStylesheet(theme, styleOptions));
  }, [styleOptions, theme]);

  // Layout settings from the control panel: re-run on the live drawing ('manual' keeps every position)
  useEffect(() => {
    const cy = cyRef.current;
    const key = `${viewer.layout}|${viewer.distance}|${viewer.spread}`;
    if (!cy || key === layoutKeyRef.current) return;
    layoutKeyRef.current = key;
    if (viewer.layout === 'manual') return;
    runGraphLayout(cy, viewer.layout, { distance: viewer.distance, spread: viewer.spread, nodes: graphRef.current.nodes.length });
    cy.fit(undefined, 20);
    if (typeof cy.zoom === 'function') changeViewer({ fitGrowth: readableGrowth(cy.zoom(), graphRef.current.nodes.length) });
  }, [viewer.layout, viewer.distance, viewer.spread]);

  // Hide/show: only display changes on the live instance - no re-creation, no layout run
  useEffect(() => {
    const cy = cyRef.current;
    if (cy) applyGraphVisibility(cy, visibilityRef.current.groups, visibilityRef.current.nodes, visibilityRef.current.edges);
  }, [hiddenGroups, hiddenNodes, hiddenOutcomes, legendFilter, graph, isolateId]);

  return {
    findNode
  };
}
