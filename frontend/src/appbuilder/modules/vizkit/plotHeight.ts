import { useGrowsWithContent } from '../../components/canvas/flowSizing';

/** Drawing height without a fixed tile height: chartHeight in px (at least 80), else the default. */
export const DEFAULT_PLOT_HEIGHT = 280;
export const plotHeightOf = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 80 ? Math.round(n) : DEFAULT_PLOT_HEIGHT;
};

/**
 * Minimum height of a chart that fills its box: in a tile that grows with its content the box would collapse to
 * nothing, so it keeps chartHeight there. A tile with a fixed height decides alone (0).
 */
export const usePlotMinHeight = (component: { gridHeight?: unknown; properties?: Record<string, any> }): number => {
  const growsWithContent = useGrowsWithContent();
  return growsWithContent && !component.gridHeight ? plotHeightOf(component.properties?.chartHeight) : 0;
};
