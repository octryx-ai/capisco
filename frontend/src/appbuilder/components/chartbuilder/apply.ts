import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import type { ContainerComponent } from '../../types';
import type { DatasetFields } from '../../chartquery/types';
import type { BuilderCrossFilter, BuilderState } from './state';
import { emitSettings, receiveSettings } from '../../crossfilter/model';
import type { Built } from './spec';
import { widgetProps } from './widgetProps';

/**
 * "Apply": the chart becomes a named page query of kind 'chart' and the widget reads it.
 *
 * The query the widget already reads is updated when it is a chart query; an SQL or provider query is never
 * overwritten (other widgets may read it, and its SQL would be lost) - the chart then gets a query of its own.
 */

export const cleanQueryName = (name: string): string => {
  const clean = String(name || '')
    .trim()
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/^_+/, '');
  return clean ? (/^[A-Za-z]/.test(clean) ? clean : `q${clean}`).slice(0, 60) : '';
};

/** A free name for a new chart query, from the widget's title: "Orders per day" -> chartOrdersPerDay. */
export const suggestQueryName = (component: Pick<ContainerComponent, 'id' | 'content'>, taken: string[]): string => {
  const words = String(component.content || '')
    .normalize('NFKD')
    .replace(/[^\w\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  const base =
    cleanQueryName(words.length ? 'chart' + words.map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('') : `chart_${component.id}`) || 'chart';
  let name = base;
  let n = 2;
  while (taken.includes(name)) name = `${base}${n++}`;
  return name;
};

/** The name the builder starts with: the widget's chart query, or a new one. */
export const startQueryName = (component: ContainerComponent, queries: Record<string, PageQueryDef>): string => {
  const current = String(component.properties?.queryName || '');
  if (current && queries[current]?.kind === 'chart') return current;
  return suggestQueryName(component, Object.keys(queries));
};

export const chartQueryDef = (state: BuilderState, built: Built, previous?: PageQueryDef): PageQueryDef => {
  const def: PageQueryDef = {
    ...(previous?.kind === 'chart' ? previous : {}),
    name: state.queryName,
    kind: 'chart',
    datasetId: state.datasetId,
    sql: '',
    // the page's cross-filters narrow this chart unless the builder switched receiving off
    chart: { ...built.spec, crossFilter: state.interaction.crossFilter?.receive !== 'off' }
  };
  if (Object.keys(built.params).length) def.params = built.params;
  else delete def.params;
  if (state.interaction.refreshFrom) def.refreshFrom = state.interaction.refreshFrom;
  else delete def.refreshFrom;
  if (state.interaction.refreshIntervalMs) def.refreshIntervalMs = state.interaction.refreshIntervalMs;
  else delete def.refreshIntervalMs;
  // provider/SQL leftovers of a query of the same name never apply to a chart
  delete def.providerId;
  delete def.graphName;
  delete def.returnColumns;
  delete def.derive;
  return def;
};

/** The widget's cross-filter settings as the builder starts with them (crossFilter* properties). */
export const builderCrossFilter = (props: Record<string, unknown> = {}): BuilderCrossFilter => {
  const emit = emitSettings(props);
  const receive = receiveSettings(props);
  return {
    emit: emit.mode === 'auto' ? '' : emit.mode,
    fields: emit.fields,
    receive: receive.off ? 'off' : '',
    ignore: receive.ignore,
    map: String(props.crossFilterMap ?? '')
  };
};

/** The crossFilter* widget properties of the builder's settings (empty values = the defaults). */
export const crossFilterProps = (cf?: BuilderCrossFilter): Record<string, string> => {
  if (!cf) return {};
  return {
    crossFilterEmit: cf.emit === 'fields' && !cf.fields.length ? '' : cf.emit,
    crossFilterFields: cf.emit === 'fields' ? cf.fields.join(',') : '',
    crossFilterReceive: cf.receive,
    crossFilterIgnore: cf.receive === 'off' ? '' : cf.ignore.join(','),
    crossFilterMap: cf.receive === 'off' ? '' : cf.map.trim()
  };
};

/** Only what differs from the defaults, or clears a value the widget had - pages without cross-filtering stay as they were. */
const crossFilterWrites = (cf: BuilderCrossFilter | undefined, before: Record<string, unknown> = {}): Record<string, string> =>
  Object.fromEntries(Object.entries(crossFilterProps(cf)).filter(([key, value]) => value !== '' || (before[key] !== undefined && before[key] !== '')));

export interface Applied {
  queries: PageQueryDef[];
  update: Partial<ContainerComponent>;
}

export const applyBuilder = (
  state: BuilderState,
  built: Built,
  component: ContainerComponent,
  queries: Record<string, PageQueryDef>,
  fields?: DatasetFields | null
): Applied => {
  const name = state.queryName;
  const previous = queries[name];
  if (previous && previous.kind !== 'chart') throw new Error(`The page query "${name}" is not a chart query.`);
  const def = chartQueryDef(state, built, previous);
  const list = Object.values(queries);
  // A new name adds a query; the one the widget read before stays (another widget may read it - nothing is deleted).
  const next = previous ? list.map(q => (q.name === name ? def : q)) : [...list, def];
  const patch = widgetProps(state, built, fields, component.properties);
  const update: Partial<ContainerComponent> = {
    properties: { ...(component.properties || {}), ...patch.properties, ...crossFilterWrites(state.interaction.crossFilter, component.properties) }
  } as Partial<ContainerComponent>;
  if (patch.type !== component.type) (update as any).type = patch.type;
  return { queries: next, update };
};
