import React, { useEffect, useMemo, useRef } from 'react';
import cytoscape, { Core } from 'cytoscape';
import { useVizTheme } from '../../../appbuilder/viz/useVizTheme';
import { useIconLibraryVersion } from '../../../appbuilder/icons/iconLibrary';
import { layOutCards } from './objectGraphLayout';
import { GraphEdgeSpec, GraphNodeSpec, graphElements, objectGraphStyle } from './objectGraphElements';
import './objectGraph.css';

interface ObjectGraphCanvasProps {
  nodes: GraphNodeSpec[];
  edges: GraphEdgeSpec[];
  selected?: string | null;
  layout?: 'cose' | 'breadthfirst' | 'concentric';
  label: string;
  onSelect?: (id: string | null) => void;
  onOpen?: (id: string) => void;
}

/**
 * Draws types or objects as the graph widget's cards (icon, name, second line, status mark, round flag) with
 * cytoscape. The layout runs again only when nodes come or go; a click selects, a double click opens.
 */
export const ObjectGraphCanvas: React.FC<ObjectGraphCanvasProps> = ({ nodes, edges, selected, layout = 'cose', label, onSelect, onOpen }) => {
  const theme = useVizTheme();
  const iconVersion = useIconLibraryVersion();
  const container = useRef<HTMLDivElement>(null);
  const cy = useRef<Core | null>(null);
  const handlers = useRef({ onSelect, onOpen });
  handlers.current = { onSelect, onOpen };
  const shape = useMemo(() => [...nodes.map(n => n.id), '|', ...edges.map(e => e.id)].join(','), [nodes, edges]);
  const elements = useMemo(() => graphElements(theme, nodes, edges), [theme, nodes, edges, iconVersion]);

  useEffect(() => {
    if (!container.current) return undefined;
    const instance = cytoscape({ container: container.current, elements: [], style: objectGraphStyle(theme),
      wheelSensitivity: 0.25, minZoom: 0.2, maxZoom: 2.5, boxSelectionEnabled: false });
    instance.on('tap', 'node', e => handlers.current.onSelect?.(e.target.id()));
    instance.on('dbltap', 'node', e => handlers.current.onOpen?.(e.target.id()));
    instance.on('tap', e => { if (e.target === instance) handlers.current.onSelect?.(null); });
    cy.current = instance;
    return () => {
      instance.destroy();
      cy.current = null;
    };
  }, []);

  useEffect(() => {
    cy.current?.style(objectGraphStyle(theme) as any);
  }, [theme]);

  // New or removed elements: rebuild and lay out again, keeping where known nodes were.
  useEffect(() => {
    const instance = cy.current;
    if (!instance) return;
    const before = new Map(instance.nodes().map(n => [n.id(), { ...n.position() }] as const));
    instance.elements().remove();
    instance.add(elements);
    if (before.size > 0 && nodes.every(n => before.has(n.id))) {
      instance.nodes().forEach(n => { const p = before.get(n.id()); if (p) n.position(p); });
    } else {
      layOutCards(instance, layout);
      instance.fit(undefined, 24);
    }
  }, [shape]);

  // Pictures and labels that changed without a structural change are updated in place.
  useEffect(() => {
    const instance = cy.current;
    if (!instance) return;
    elements.forEach((el: any) => {
      const existing = instance.getElementById(el.data.id);
      if (existing.nonempty()) {
        existing.data(el.data);
        existing.classes(el.classes);
      }
    });
  }, [elements]);

  useEffect(() => {
    const instance = cy.current;
    if (!instance) return;
    instance.nodes().unselect();
    if (selected) instance.getElementById(selected).select();
  }, [selected, shape]);

  return <div ref={container} className="og-canvas" role="img" aria-label={label} />;
};
