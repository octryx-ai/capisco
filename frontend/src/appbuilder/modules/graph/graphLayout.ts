import { Core } from 'cytoscape';
import { radialPositions } from './graphPresets';

const LAYOUTS: Record<string, any> = {
  cose: { name: 'cose', animate: false, nodeRepulsion: 8000, idealEdgeLength: 90, padding: 12 },
  // Rings around the focus entity (node data 'ring', see graphPresets.radialRings)
  radial: { name: 'concentric', animate: false, minNodeSpacing: 30, padding: 12, avoidOverlap: true, startAngle: 1.5 * Math.PI,
    concentric: (n: any) => Number(n.data('ring')) || 0, levelWidth: () => 1 },
  concentric: { name: 'concentric', animate: false, minNodeSpacing: 24, padding: 12 },
  breadthfirst: { name: 'breadthfirst', animate: false, spacingFactor: 1.1, padding: 12 },
  circle: { name: 'circle', animate: false, padding: 12 },
  grid: { name: 'grid', animate: false, padding: 12 }
};

/** Viewer tuning of a layout: distance stretches edges/spacing, spread pushes nodes apart. */
export interface LayoutTuning { distance?: number; spread?: number; nodes?: number }

/** The layout options with the viewer's distance/spread applied (1/1 = the configured look). */
export const tunedLayout = (name: string, tuning: LayoutTuning = {}): any => {
  const base = { ...LAYOUTS[name] };
  const d = tuning.distance && tuning.distance > 0 ? tuning.distance : 1;
  const s = tuning.spread && tuning.spread > 0 ? tuning.spread : 1;
  if (d === 1 && s === 1 && !(tuning.nodes && tuning.nodes > 300)) return base;
  switch (name) {
    case 'cose':
      return { ...base, idealEdgeLength: Math.round(90 * d), nodeRepulsion: Math.round(8000 * s * s),
        // Large graphs: fewer iterations keep the first drawing fast (500+ nodes)
        ...(tuning.nodes && tuning.nodes > 300 ? { numIter: 600, coolingFactor: 0.95 } : {}) };
    case 'concentric': return { ...base, minNodeSpacing: Math.round(24 * d * s) };
    case 'radial': return { ...base, minNodeSpacing: Math.round(30 * d * s) };
    case 'breadthfirst': return { ...base, spacingFactor: 1.1 * d * s };
    default: return { ...base, spacingFactor: d * s };
  }
};

/**
 * Runs the configured layout; if it throws, the 'grid' layout instead, so a
 * layout failure costs the arrangement, never the tile. Returns the layout that
 * was used (null when even 'grid' failed and the nodes keep their places).
 */
export const runGraphLayout = (cy: Pick<Core, 'layout'>, layoutName: string, tuning?: LayoutTuning): string | null => {
  const wanted = LAYOUTS[layoutName] ? layoutName : 'cose';
  for (const name of wanted === 'grid' ? ['grid'] : [wanted, 'grid']) {
    try {
      if (name === 'radial') {
        // Own placement: ellipses shaped like the nodes (cards are wide), see graphPresets.radialPositions
        const c = cy as unknown as Core;
        const items = c.nodes().map((n: any) => ({ id: n.id(), ring: Number(n.data('ring')) || 0, w: n.width(), h: n.height() + (n.data('w') ? 0 : 22),
          group: String(n.data('group') || ''), label: String(n.data('label') || '') }))
          .map(i => (i.w < 100 && i.h < 100 ? { ...i, w: Math.max(i.w, 104) } : i));
        const links = c.edges().map((e: any) => ({ source: e.data('source'), target: e.data('target') }));
        const positions = radialPositions(items, links, (tuning?.distance || 1) * (tuning?.spread || 1));
        cy.layout({ name: 'preset', positions: (n: any) => positions.get(n.id()) || { x: 0, y: 0 }, fit: true, padding: 12, animate: false } as any).run();
        return name;
      }
      cy.layout(tunedLayout(name, tuning)).run();
      return name;
    } catch (e) {
      console.warn(`[Graph] layout '${name}' failed`, e);
    }
  }
  return null;
};
