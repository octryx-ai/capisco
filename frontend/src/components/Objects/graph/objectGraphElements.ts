import type { VizTheme } from '../../../appbuilder/viz/theme';
import { GRAPH_IMAGE_CLASS, graphStylesheet } from '../../../appbuilder/modules/graph/graphStyle';
import { CARD_SIZE, accentColor, cardUrl, edgeInk, roundFlagSvg, statusLevel, statusMarkSvg, statusTone, strokeTone } from '../../../appbuilder/modules/graph/graphPresets';
import { cachedPicture } from '../../../appbuilder/modules/graph/graphElementLook';
import { graphGroupSlot } from '../../../appbuilder/modules/graph/graphGroups';
import { flagIconUrl, iconGlyph } from '../../../appbuilder/icons/iconLibrary';
import { countryAlpha2 } from '../../../appbuilder/components/country/CountryValue';

/** A node of an object or schema graph: a card with the type's icon, a second line, a status mark and a flag. */
export interface GraphNodeSpec {
  id: string;
  name: string;
  sub?: string;
  icon?: string | null;
  /** Colours the icon tile; nodes of one group share a colour. */
  group: string;
  status?: string | null;
  country?: string | null;
  /** A suggestion or rejected element: drawn faded. */
  faded?: boolean;
}

/** A relation edge (solid, with its name) or an is-a edge (dashed, hollow arrow towards the super type). */
export interface GraphEdgeSpec {
  id: string;
  source: string;
  target: string;
  label?: string;
  kind: 'relation' | 'isa';
  faded?: boolean;
}

/** The type colour of a group from the chart system's categorical slots. */
export const groupColor = (theme: VizTheme, group: string): string =>
  theme.categorical[graphGroupSlot(group, theme.categorical.length)];

/** Cytoscape elements: card pictures as in the graph widget's card style. */
export const graphElements = (theme: VizTheme, nodes: GraphNodeSpec[], edges: GraphEdgeSpec[]): any[] => {
  const ids = new Set(nodes.map(n => n.id));
  const cards = nodes.map(n => {
    const tone = strokeTone(groupColor(theme, n.group), theme.mode);
    const glyph = iconGlyph(n.icon || 'box', tone) || iconGlyph('box', tone);
    const level = n.status ? statusLevel(n.status) : null;
    const mark = level && level !== 'mark'
      ? cachedPicture(`mark|${level}|${theme.surface}`, () => statusMarkSvg(level, statusTone(level, theme, tone), theme.surface))
      : null;
    const flag = n.country ? flagIconUrl(n.country) : null;
    const round = flag ? cachedPicture(`flag|${flag.length}|${flag.slice(-48)}|${theme.surface}`, () => roundFlagSvg(flag, theme.surface, theme.grid)) : null;
    const url = cardUrl({ width: CARD_SIZE.width, height: CARD_SIZE.height, name: n.name, sub: n.sub, icon: glyph, color: tone,
      flag: round, code: round ? countryAlpha2(n.country) || '' : '', mark, theme });
    return {
      group: 'nodes',
      classes: [GRAPH_IMAGE_CLASS, n.faded ? 'og-faded' : ''].filter(Boolean).join(' '),
      data: { id: n.id, label: n.name, color: tone, size: CARD_SIZE.width, w: CARD_SIZE.width, h: CARD_SIZE.height,
        bgImages: [url], bgW: ['100%'], bgH: ['100%'], bgX: ['50%'], bgY: ['50%'] }
    };
  });
  const links = edges.filter(e => ids.has(e.source) && ids.has(e.target)).map(e => ({
    group: 'edges',
    classes: [`og-${e.kind}`, e.faded ? 'og-faded' : ''].filter(Boolean).join(' '),
    data: { id: e.id, source: e.source, target: e.target, label: e.label || '', color: edgeInk(theme), width: 1.4,
      lineStyle: e.kind === 'isa' ? 'dashed' : 'solid' }
  }));
  return [...cards, ...links];
};

/** The graph widget's card stylesheet, with is-a edges drawn apart from relations. */
export const objectGraphStyle = (theme: VizTheme): any[] => [
  ...graphStylesheet(theme, { curve: 'curved', nodeLabels: false, edgeLabels: true, focusColor: accentColor(theme), large: false, preset: 'card' }),
  { selector: 'edge.og-isa', style: { 'target-arrow-shape': 'triangle', 'target-arrow-fill': 'hollow', 'arrow-scale': 1.3,
    'line-color': theme.ink.secondary, 'target-arrow-color': theme.ink.secondary, width: 1.6, label: '' } },
  { selector: 'node.og-faded', style: { opacity: 0.72, 'border-style': 'dashed', 'border-width': 1.2 } },
  { selector: 'edge.og-faded', style: { opacity: 0.6 } },
  { selector: 'node:selected', style: { 'border-color': accentColor(theme), 'border-width': 2 } }
];
