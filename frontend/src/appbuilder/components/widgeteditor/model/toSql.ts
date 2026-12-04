import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import type { BuilderState } from '../../chartbuilder/state';

/**
 * "Continue with SQL" (admins only): turns a fields tile into a hand-written SQL page query via POST /chart/explain,
 * first dropping what one statement cannot do (top N, comparisons, gap filling, drill, cross-filtering) so no column goes missing.
 * Page filter links and relative ranges become today's values, and there is no way back to fields.
 */

export type DroppedPart = 'topN' | 'comparison' | 'band' | 'fill' | 'rolling' | 'drill' | 'crossFilter';

export interface Reduced {
  state: BuilderState;
  dropped: DroppedPart[];
  /** page filters / page values the chart was linked to - fixed values in the SQL */
  fixed: string[];
}

export const reduceForSql = (state: BuilderState, pageCrossFilter = false): Reduced => {
  const dropped: DroppedPart[] = [];
  const a = state.analysis;
  if (state.topN) dropped.push('topN');
  if (a.comparison?.offsets.length) dropped.push('comparison');
  if (a.band) dropped.push('band');
  if (a.fill) dropped.push('fill');
  if (a.rolling) dropped.push('rolling');
  if (state.interaction.pointClick === 'drill') dropped.push('drill');
  if (pageCrossFilter && state.interaction.crossFilter?.receive !== 'off') dropped.push('crossFilter');
  const fixed = [...new Set([state.time?.bind, ...state.filters.map(f => f.bind)].filter((b): b is string => !!b && !!b.trim()))];
  return {
    state: {
      ...state,
      topN: null,
      analysis: a.contribution ? { contribution: a.contribution } : {},
      interaction: { ...state.interaction, pointClick: state.interaction.pointClick === 'drill' ? '' : state.interaction.pointClick }
    },
    dropped,
    fixed
  };
};

/** Keys only a chart query has; an SQL query of the same name drops them. */
const CHART_ONLY: Array<keyof PageQueryDef> = ['chart', 'params', 'kind', 'providerId', 'graphName', 'returnColumns', 'derive'];

/**
 * The SQL page query that replaces a chart query of the same name: its loading settings, description and every
 * key the editor does not know stay; the description of the chart goes.
 */
export const sqlQueryFrom = (previous: PageQueryDef | undefined, name: string, datasetId: string, sql: string): PageQueryDef => {
  const out: any = { ...(previous || {}) };
  for (const key of CHART_ONLY) delete out[key];
  return { ...out, name, datasetId, sql };
};
