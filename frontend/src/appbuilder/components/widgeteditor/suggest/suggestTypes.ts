import type { DatasetFields } from '../../../chartquery/types';
import type { BuilderState, BuilderTypeId, TypeInfo } from '../../chartbuilder/state';
import { typeInfo } from '../../chartbuilder/state';

/**
 * Display suggestions for the chosen fields: time + number -> line, category + number -> bars, category + split -> stacked bars,
 * a single number -> key figure, two numbers -> bars/scatter. Only types that can show the choice are offered (chartbuilder/state.ts).
 */

export const xIsTime = (state: BuilderState, fields: DatasetFields | null): boolean => {
  if (!state.x) return false;
  if (state.x.grain) return true;
  return fields?.fields.find(f => f.name === state.x!.column)?.type === 'time';
};

const fits = (info: TypeInfo, state: BuilderState, time: boolean): boolean => {
  const m = state.metrics.length;
  const g = state.groupBy.length;
  if (info.x === 'required' && !state.x) return false;
  if (info.x === 'none' && state.x) return false;
  if (m < info.metricsMin || m > info.metricsMax) return false;
  if (g < info.groupsMin || g > info.groupsMax) return false;
  if (info.timeXOnly && !time) return false;
  if (time && !info.timeX) return false;
  return true;
};

export const suggestTypes = (state: BuilderState, fields: DatasetFields | null, max = 4): BuilderTypeId[] => {
  if (state.metrics.length === 0) return [];
  const time = xIsTime(state, fields);
  const split = state.groupBy.length > 0;
  let ranked: BuilderTypeId[];
  if (!state.x) ranked = state.metrics.length === 1 ? ['bignumber', 'stat', 'table'] : ['table', 'funnel', 'bullet'];
  else if (time) ranked = split ? ['line', 'barStacked', 'area', 'heatmap', 'table'] : ['line', 'area', 'bar', 'timeseriestable', 'table'];
  else if (split) ranked = ['barStacked', 'bar', 'heatmap', 'table'];
  else if (state.metrics.length === 2) ranked = ['bar', 'scatter', 'table'];
  else ranked = ['bar', 'pie', 'treemap', 'table'];
  return ranked.filter(id => fits(typeInfo(id), state, time)).slice(0, max);
};
