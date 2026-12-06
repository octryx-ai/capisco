import type { VizTheme } from '../../viz/theme';
import { MARKS } from '../../viz/theme';
import { graphHiddenStyle } from './graphVisibility';
import { GRAPH_FONT, GraphStyleName, accentColor, edgeInk } from './graphPresets';

/**
 * The cytoscape stylesheet of the graph widget, as a function of the viewer's display settings - so
 * switching straight/curved edges or captions restyles the live drawing instead of rebuilding it (no new
 * layout run). The base rules are the ones the widget always had; the rules for pictures, glow and focus
 * only match elements that carry the matching class, so a graph without icons draws exactly as before.
 */

export interface GraphStyleOptions {
  /** 'curved' (bezier, the old look) or 'straight'. */
  curve: 'curved' | 'straight';
  /** Node captions on/off (control panel "values"). */
  nodeLabels: boolean;
  /** Edge captions on/off (control panel "amounts"). */
  edgeLabels: boolean;
  /** Colour of the focus ring (the page's own entity). */
  focusColor: string;
  /** Many elements: cheaper drawing (no captions below a readable zoom). */
  large: boolean;
  /** The graph style; absent = classic. */
  preset?: GraphStyleName;
  /** Node caption font size and width in px (captionSize, captionMaxWidth); absent = the style's own. */
  captionSize?: number;
  captionWidth?: number;
}

/** A caption setting in px within bounds; anything else leaves the style's own value. */
export const captionPixels = (raw: unknown, min: number, max: number): number | undefined => {
  const n = Number(raw);
  return raw === '' || raw === null || raw === undefined || !Number.isFinite(n) ? undefined : Math.max(min, Math.min(max, Math.round(n)));
};

/** Caption size and width from the properties, grown with the nodes after a readable fit (growth > 1). */
export const captionOptions = (size: unknown, width: unknown, preset: GraphStyleName, growth = 1): Pick<GraphStyleOptions, 'captionSize' | 'captionWidth'> => {
  const px = captionPixels(size, 8, 24);
  const w = captionPixels(width, 40, 400);
  if (growth <= 1) return { captionSize: px, captionWidth: w };
  return {
    captionSize: Math.round((px ?? (preset === 'classic' ? MARKS.labelFontSize : 11)) * growth),
    captionWidth: Math.round((w ?? (preset === 'classic' ? 90 : 110)) * growth)
  };
};

export const GRAPH_IMAGE_CLASS = 'apb-graph-img';
export const GRAPH_ICON_CLASS = 'apb-graph-icon';
export const GRAPH_FOCUS_CLASS = 'apb-graph-focus';
export const GRAPH_GLOW_CLASS = 'apb-graph-glow';
/** A node with a highlight value that does not glow: a ring in its status colour. */
export const GRAPH_STATUS_CLASS = 'apb-graph-status';
/** Focus mode: elements outside the selected node's neighbourhood step back. */
export const GRAPH_DIM_CLASS = 'apb-graph-dim';
export const GRAPH_NEAR_CLASS = 'apb-graph-near';
/** A bundle of look-alike leaves ("+12 other accounts", graphBundles.ts): a dashed ring says "more inside". */
export const GRAPH_BUNDLE_CLASS = 'apb-graph-bundle';

export const graphStylesheet = (theme: VizTheme, o: GraphStyleOptions): any[] => [
  {
    selector: 'node',
    style: {
      'background-color': 'data(color)',
      width: 'data(size)',
      height: 'data(size)',
      label: o.nodeLabels ? 'data(label)' : '',
      'font-family': MARKS.fontFamily,
      'font-size': o.captionSize ?? MARKS.labelFontSize,
      // The label carries an ink token, not the node colour
      color: theme.ink.primary,
      'text-valign': 'bottom',
      'text-margin-y': 4,
      'text-max-width': `${o.captionWidth ?? 90}px`,
      'text-wrap': 'ellipsis',
      // Label below the node on a surface plate, so edges running under it do not cut the text
      'text-background-color': theme.surface,
      'text-background-opacity': 0.85,
      'text-background-padding': '2px',
      'text-background-shape': 'roundrectangle',
      // Captions disappear when zoomed out too far to read them (label culling)
      'min-zoomed-font-size': o.large ? 9 : 6,
      // A 2px ring in the surface colour instead of a border
      'border-width': MARKS.surfaceGap,
      'border-color': theme.surface,
      'overlay-padding': 8
    }
  },
  {
    selector: 'edge',
    style: {
      'line-color': 'data(color)',
      'line-style': 'data(lineStyle)',
      width: 'data(width)',
      'curve-style': o.curve === 'straight' ? 'straight' : 'bezier',
      'target-arrow-shape': 'triangle',
      'target-arrow-color': 'data(color)',
      'arrow-scale': 0.8,
      label: o.edgeLabels ? 'data(label)' : '',
      'font-family': MARKS.fontFamily,
      'font-size': 9,
      color: theme.ink.muted,
      // Along the line, on a plate, nudged off the line; dropped when zoomed out too far to read
      'text-rotation': 'autorotate',
      'text-margin-y': -7,
      'text-background-color': theme.surface,
      'text-background-opacity': 0.85,
      'text-background-padding': '2px',
      'text-background-shape': 'roundrectangle',
      'min-zoomed-font-size': o.large ? 8 : 6,
      'text-events': 'no'
    }
  },
  {
    // Pictures: glow, icon and badge as background layers (graphVisuals.nodeLayers)
    selector: `node.${GRAPH_IMAGE_CLASS}`,
    style: {
      'background-image': 'data(bgImages)',
      'background-width': 'data(bgW)',
      'background-height': 'data(bgH)',
      'background-position-x': 'data(bgX)',
      'background-position-y': 'data(bgY)',
      'background-fit': 'none',
      'background-clip': 'none',
      'background-image-containment': 'inside'
    }
  },
  {
    // A node drawn as its icon: the picture is the node, no disc behind it
    selector: `node.${GRAPH_ICON_CLASS}`,
    style: { 'background-opacity': 0, 'border-width': 0 }
  },
  {
    // A plain circle that glows: a soft halo under it
    selector: `node.${GRAPH_GLOW_CLASS}`,
    style: { 'underlay-color': 'data(glow)', 'underlay-opacity': 0.38, 'underlay-padding': 9, 'underlay-shape': 'ellipse' }
  },
  {
    selector: `node.${GRAPH_FOCUS_CLASS}`,
    style: { 'outline-width': 3, 'outline-color': 'data(focusColor)', 'outline-offset': 3, 'outline-opacity': 0.9 }
  },
  {
    // No glow: the highlighted node gets a ring in its status colour
    selector: `node.${GRAPH_STATUS_CLASS}`,
    style: { 'border-width': 3, 'border-color': 'data(statusColor)' }
  },
  {
    selector: 'node:selected',
    style: { 'border-color': theme.ink.primary, 'border-width': 3 }
  },
  {
    selector: `node.${GRAPH_ICON_CLASS}:selected`,
    style: { 'underlay-color': theme.ink.primary, 'underlay-opacity': 0.18, 'underlay-padding': 6, 'underlay-shape': 'ellipse' }
  },
  ...(o.preset && o.preset !== 'classic' ? presetRules(theme, o) : []),
  // The count badge sits on the corner of the disc: not clipped to the round shape
  {
    selector: `node.${GRAPH_BUNDLE_CLASS}`,
    style: { 'border-style': 'dashed', 'border-width': 1.5, 'border-color': 'data(color)', 'background-clip': 'none' }
  },
  graphHiddenStyle
];

/**
 * The rules of the outline, solid and card styles, after the base rules (they
 * win). Shared: the house typeface, captions on a surface plate, neutral edges
 * whose OUTCOME shows in the arrow head and in a caption pill, a thin outer
 * ring in the status colour, the accent for the focus entity and the selection,
 * and focus mode (dim everything outside the selected neighbourhood).
 */
const presetRules = (theme: VizTheme, o: GraphStyleOptions): any[] => {
  const accent = accentColor(theme);
  const neutral = edgeInk(theme);
  const curved = o.curve === 'curved';
  const card = o.preset === 'card';
  const rules: any[] = [
    {
      selector: 'node',
      style: {
        'font-family': GRAPH_FONT,
        'font-size': o.captionSize ?? 11,
        'font-weight': 500,
        color: theme.ink.primary,
        'text-margin-y': 5,
        'text-max-width': `${o.captionWidth ?? 110}px`,
        'text-background-opacity': 0.92,
        'text-background-padding': '2px',
        'min-zoomed-font-size': o.large ? 9 : 7,
        'overlay-opacity': 0,
        'transition-property': 'opacity',
        'transition-duration': 120
      }
    },
    {
      selector: 'edge',
      style: {
        'line-color': neutral,
        'line-style': 'data(lineStyle)',
        width: 'data(width)',
        'curve-style': curved ? 'unbundled-bezier' : 'straight',
        ...(curved ? { 'control-point-distances': 'data(bend)', 'control-point-weights': 0.5 } : {}),
        'target-arrow-shape': 'triangle',
        'target-arrow-color': 'data(arrow)',
        'arrow-scale': 0.9,
        'font-family': GRAPH_FONT,
        'font-size': 10,
        'font-weight': 500,
        color: 'data(labelInk)',
        // A horizontal pill on the line: reads at every angle, never upside down
        'text-rotation': 'none',
        'text-margin-y': 0,
        'text-background-color': theme.surface,
        'text-background-opacity': 1,
        'text-background-padding': '3px',
        'text-background-shape': 'roundrectangle',
        'text-border-width': 1,
        'text-border-color': 'data(pill)',
        'text-border-opacity': 1,
        'min-zoomed-font-size': o.large ? 9 : 8,
        'overlay-opacity': 0
      }
    },
    {
      // Status: a thin ring outside the node, in the status colour (plus the status mark in the picture)
      selector: `node.${GRAPH_STATUS_CLASS}`,
      style: { 'outline-width': 2, 'outline-color': 'data(statusColor)', 'outline-offset': card ? 2 : 2.5, 'outline-opacity': 1 }
    },
    {
      // The focus entity: the accent, a stronger ring and a stronger caption - no halo
      selector: `node.${GRAPH_FOCUS_CLASS}`,
      style: { 'border-color': 'data(focusColor)', 'border-width': card ? 2 : 3, 'font-weight': 600, 'outline-width': 0 }
    },
    {
      selector: `node.${GRAPH_FOCUS_CLASS}.${GRAPH_STATUS_CLASS}`,
      style: { 'outline-width': 2, 'outline-color': 'data(statusColor)', 'outline-offset': card ? 2 : 2.5 }
    },
    {
      selector: 'node:selected',
      style: { 'border-color': accent, 'border-width': card ? 2 : 3, 'underlay-opacity': 0 }
    },
    { selector: `.${GRAPH_DIM_CLASS}`, style: { opacity: 0.16 } },
    { selector: `edge.${GRAPH_NEAR_CLASS}`, style: { 'line-color': theme.ink.muted, 'z-index': 2 } },
    { selector: 'edge:selected', style: { 'line-color': accent, 'z-index': 3 } }
  ];
  if (o.preset === 'outline') {
    rules.splice(1, 0, {
      selector: 'node',
      style: { 'background-color': theme.surface, 'background-opacity': 1, 'border-width': 1.5, 'border-color': 'data(color)' }
    });
  } else if (o.preset === 'solid') {
    rules.splice(1, 0, {
      selector: 'node',
      style: { 'background-color': 'data(color)', 'background-opacity': 1, 'border-width': 2, 'border-color': theme.surface }
    });
  } else if (card) {
    rules.splice(1, 0, {
      selector: 'node',
      style: {
        shape: 'round-rectangle',
        'corner-radius': 8,
        width: 'data(w)',
        height: 'data(h)',
        'background-color': theme.surface,
        'background-opacity': 1,
        'border-width': 1,
        'border-color': theme.mode === 'dark' ? theme.axis : '#d5d9e0',
        // The name and the second line are part of the card's picture
        label: ''
      }
    });
  }
  return rules;
};
