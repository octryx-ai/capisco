import type { VizTheme } from '../../../viz/theme';

/** Leaflet's class of the pane the outline basemap draws into (Pane name "apb-basemap"). */
export const BASEMAP_PANE_CLASS = 'leaflet-apb-basemap-pane';

/** The map background: the page's map token (mapBackground) when it sets one, else the chart plane. */
export const mapBackground = (theme: VizTheme): string => `var(--apb-map-bg, ${theme.plane})`;

/**
 * Land and borders of the outline basemap from the page's map tokens (mapLand, mapStroke), with the chart theme as
 * fallback. A CSS rule, because Leaflet writes colours as SVG attributes that cannot name a variable.
 */
export const outlineBasemapCss = (scope: string, theme: VizTheme): string =>
  `${scope} .${BASEMAP_PANE_CLASS} path{fill:var(--apb-map-land, ${theme.grid});stroke:var(--apb-map-stroke, ${theme.surface})}`;
