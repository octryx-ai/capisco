import type { DatasetFields } from '../../chartquery/types';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import type { ContainerComponent } from '../../types';
import type { BuilderState } from '../../components/chartbuilder/state';
import { emptyState, newKey, typeInfo } from '../../components/chartbuilder/state';
import type { Built } from '../../components/chartbuilder/spec';
import { buildSpec } from '../../components/chartbuilder/spec';
import { chartQueryDef, suggestQueryName } from '../../components/chartbuilder/apply';
import { widgetProps } from '../../components/chartbuilder/widgetProps';
import { NEW_CHART_LOOK } from '../../components/chartbuilder/init';
import { aggregateLabels } from '../../components/chartbuilder/texts';
import { newTileId } from '../../components/tiles/placement';
import type { HeaderFilter, PageFiltersDef } from '../../pagefilters/model';
import { DEFAULT_RANGES, DEFAULT_ZONE, defaultTimeOf, specText, timeBindingOf } from '../../pagefilters/model';
import { followPage } from '../../pagefilters/follow';
import type { TemplateDef, Text, TileRecipe } from './registry';
import type { Answers } from './answers';
import { parseMeasure } from './answers';
import type { TFunc } from '../../../utils/translateFunction';

/**
 * A template's answers -> tiles, each with its chart query, exactly as the tile editor would write them: the builder
 * state (chartbuilder/state.ts) is filled from the recipe, buildSpec makes the description, chartQueryDef the page
 * query, widgetProps the widget's properties. Nothing here is new layout: a tile is a component with queryName and
 * columnSpan, a query is a page query of kind chart - the same JSON a hand-built tile has.
 */


export interface BuildContext {
  fields: DatasetFields;
  /** the header the tiles follow: the page's own, or the one a new page gets (plannedHeader) */
  header: PageFiltersDef | null;
  /** names already used by page queries */
  taken: string[];
  t: TFunc;
  /** the page filters by clicking a value (cross-filter on): new charts filter the page, else they drill */
  crossFilterOn?: boolean;
}

export interface BuiltTile {
  templateId: string;
  component: ContainerComponent;
  query: PageQueryDef;
  state: BuilderState;
  built: Built;
}

const text = (t: TFunc, x: Text, params?: Record<string, unknown>) => t(x.key, { defaultValue: x.text, ...(params || {}) });

const fieldLabel = (fields: DatasetFields, name?: string) => {
  const f = name ? fields.fields.find(x => x.name === name) : undefined;
  return f?.label || name || '';
};

export const measureLabel = (t: TFunc, fields: DatasetFields, choice: string): string => {
  const m = parseMeasure(choice);
  if (m.metric) return fields.metrics.find(x => x.name === m.metric)?.label || m.metric;
  if (!m.column) return t('starters.rows', { defaultValue: 'Number of rows' });
  return `${fieldLabel(fields, m.column)} (${aggregateLabels(t)[m.aggregate || 'sum']})`;
};

const grainLabel = (t: TFunc, grain: string) => t(`starters.grain.${grain}`, { defaultValue: `per ${grain}` });

/** The time range a tile reads: the header's (its default as fallback), else the last 7 days. */
const timeOf = (header: PageFiltersDef | null, column?: string): BuilderState['time'] => {
  if (header?.time) {
    const zone = header.time.timeZone || DEFAULT_ZONE;
    return { ...(column ? { column } : {}), range: specText(defaultTimeOf(header.time), zone), bind: timeBindingOf(header.time) };
  }
  return { ...(column ? { column } : {}), range: 'last 7 days' };
};

const stateFor = (recipe: TileRecipe, answers: Answers, measure: string, name: string, ctx: BuildContext): BuilderState => {
  const s = emptyState(answers.datasetId, recipe.type, name);
  const parsed = parseMeasure(measure);
  s.metrics = [{ key: newKey('m'), ...parsed }];
  if (recipe.x === 'time' && answers.time) s.x = { column: answers.time, grain: answers.grain };
  if (recipe.x === 'category' && answers.category) s.x = { column: answers.category };
  if (recipe.split && answers.category) s.groupBy = [answers.category];
  if (recipe.topN)
    s.topN = { count: recipe.topN.count, rest: recipe.topN.rest, otherLabel: recipe.topN.otherLabel ? text(ctx.t, recipe.topN.otherLabel) : undefined };
  if (recipe.sortByMetric) s.sort = { by: s.metrics[0].key, desc: true };
  s.time = timeOf(ctx.header, answers.time);
  if (ctx.header?.time?.timeZone) s.timeZone = ctx.header.time.timeZone;
  const offset = recipe.comparison === 'answer' ? answers.compare : recipe.comparison;
  if (offset) s.analysis.comparison = { offsets: [offset], output: 'actual' };
  // the usual band needs a grain up to a week (analysis.band)
  if (recipe.band && !['month', 'quarter', 'year'].includes(answers.grain)) s.analysis.band = { ...recipe.band };
  const widget = typeInfo(recipe.type).widget;
  s.look = { ...(widget === 'chart' ? NEW_CHART_LOOK : {}), ...(recipe.look || {}) };
  s.interaction = { pointClick: widget === 'chart' || typeInfo(recipe.type).pointClick ? (ctx.crossFilterOn ? 'crossfilter' : 'drill') : '' };
  // the page's filters and live update, as a new tile in the editor follows them (pagefilters/follow.ts)
  return followPage(s, ctx.fields, ctx.header);
};

/** The tiles of one template for the answers. Query names are unique against ctx.taken (which this extends). */
export const buildTemplate = (template: TemplateDef, answers: Answers, ctx: BuildContext): BuiltTile[] => {
  const out: BuiltTile[] = [];
  for (const recipe of template.tiles) {
    const measures = recipe.perMeasure ? answers.measures.slice(0, 4) : answers.measures.slice(0, 1);
    // key figures share the row (2 -> halves, 3 -> thirds, 4 -> quarters); a single one takes a quarter
    const span = recipe.perMeasure ? (measures.length <= 1 ? recipe.span : Math.floor(12 / measures.length)) : recipe.span;
    for (const measure of measures) {
      const label = measureLabel(ctx.t, ctx.fields, measure);
      const title = recipe.title
        ? text(ctx.t, recipe.title, {
            measure: label,
            category: fieldLabel(ctx.fields, answers.category),
            grain: grainLabel(ctx.t, answers.grain)
          })
        : '';
      const name = suggestQueryName({ id: template.id, content: title || label }, ctx.taken);
      ctx.taken.push(name);
      const state = stateFor(recipe, answers, measure, name, ctx);
      const built = buildSpec(state, ctx.fields);
      const patch = widgetProps(state, built, ctx.fields, {});
      const component: ContainerComponent = {
        id: newTileId(patch.type),
        type: patch.type,
        content: title,
        properties: { ...patch.properties },
        columnSpan: span
      } as ContainerComponent;
      out.push({ templateId: template.id, component, query: chartQueryDef(state, built), state, built });
    }
  }
  return out;
};

// ------------------------------------------------------------------------------------------------- the page header

export interface HeaderPlan {
  /** the range a new page opens with */
  rangeToken: string;
  /** fields offered as header filters (select, values from a small chart query) */
  filterFields: string[];
}

/** The page query that lists a filter's values: the field on x, rows counted, at most 200, in the header's range. */
export const filterOptionsQuery = (field: string, fields: DatasetFields, header: PageFiltersDef, taken: string[], datasetId: string): PageQueryDef => {
  const name = suggestQueryName({ id: field, content: `options ${field}` }, taken);
  taken.push(name);
  const s = emptyState(datasetId, 'table', name);
  s.metrics = [{ key: 'm1', aggregate: 'count' }];
  s.x = { column: field };
  s.sort = { by: 'x', desc: false };
  s.rowLimit = 200;
  s.time = timeOf(header, undefined);
  // never filtered by itself (and not by the other tiles' clicks): the list must keep every value
  s.interaction = { pointClick: '', crossFilter: { emit: 'off', fields: [], receive: 'off', ignore: [], map: '' } };
  const built = buildSpec(s, fields);
  return chartQueryDef(s, built);
};

/**
 * The header a new page gets: the time range (the template's range, the usual quick ranges) and one select per
 * chosen field, its values read by a chart query each. Returns the definition and the option queries.
 */
export const plannedHeader = (
  plan: HeaderPlan,
  fields: DatasetFields,
  datasetId: string,
  taken: string[]
): { header: PageFiltersDef; queries: PageQueryDef[] } => {
  const ranges = DEFAULT_RANGES.includes(plan.rangeToken) ? DEFAULT_RANGES : [...DEFAULT_RANGES, plan.rangeToken];
  const header: PageFiltersDef = { time: { name: 'range', ranges, defaultValue: plan.rangeToken, timeZone: DEFAULT_ZONE }, filters: [] };
  const queries: PageQueryDef[] = [];
  for (const name of plan.filterFields) {
    const field = fields.fields.find(f => f.name === name);
    if (!field || field.personal) continue;
    const options = filterOptionsQuery(name, fields, header, taken, datasetId);
    queries.push(options);
    const filter: HeaderFilter = {
      name,
      label: field.label || name,
      type: 'select',
      optionsQuery: options.name,
      valueField: name,
      labelField: name,
      allowAll: true
    };
    header.filters!.push(filter);
  }
  return { header, queries };
};
