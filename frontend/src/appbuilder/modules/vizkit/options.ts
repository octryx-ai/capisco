/**
 * The options every chart of this family shares, read from the stored properties (strings, like the other
 * panels write them). The family is new, so its defaults are the builder's defaults for a new chart: export
 * menu on, colour by value.
 */
export type Intent = 'drill' | 'select' | 'param' | 'crossfilter';

import { effectivePointClick } from '../../crossfilter/state';
import { showSummary } from '../widgetSummary';

export interface VizOptions {
  pointClick: '' | Intent;
  pointParam: string;
  exportMenu: boolean;
  stableColors: boolean;
  showSummary: boolean;
}

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());

export const vizOptions = (props: Record<string, unknown> = {}): VizOptions => {
  return {
    // nothing set + cross-filtering on for the page = the click filters the page (crossfilter/model.ts pointIntent)
    pointClick: effectivePointClick(props),
    pointParam: str(props.pointParam),
    exportMenu: str(props.exportMenu) !== 'false',
    stableColors: str(props.colorScheme) !== 'position',
    showSummary: showSummary(props)
  };
};

/** Integer property within bounds; anything unreadable gives the fallback. */
export const intProp = (raw: unknown, fallback: number, min: number, max: number): number => {
  const n = parseInt(str(raw), 10);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};

/** A JSON object of value -> text (colorMap, stateColors, seriesLabels); unreadable or not an object = {}. */
export const textMap = (raw: unknown): Record<string, string> => {
  if (!raw) return {};
  try {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, string>) : {};
  } catch {
    return {};
  }
};
