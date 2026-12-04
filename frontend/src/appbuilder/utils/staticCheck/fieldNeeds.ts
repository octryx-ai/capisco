import { text } from './layoutTiles';

/**
 * What a tile needs in terms of FIELD NAMES to show anything, read off each module rather than inferred.
 * Modules that fall back without a mapping (chart, timeline, pivot) are not listed: there a missing mapping proves nothing.
 */
export interface FieldNeed {
  /** Alternative constructions; the tile computes when ONE group is complete (e.g. raw data or pre-computed numbers). */
  groups: string[][];
  /** What the module substitutes when the property is left empty. */
  defaults?: Record<string, string>;
  /** Properties holding several comma-separated field names. */
  listen?: string[];
  /** Two properties that must not point at the same field (the flow diagram skips self-references row by row). */
  notEqual?: [string, string];
  /** The tile gets its data elsewhere and does not need the fields. */
  dropped?: (props: Record<string, unknown>) => boolean;
}

/**
 * Field needs per tile type. The defaults are the field names of the editor sample data, so against a real query they rarely match.
 */
export const FIELD_NEEDS: Record<string, FieldNeed> = {
  // Edge lists: without source, target and a positive value no edge is drawn.
  sankey: {
    groups: [['sourceField', 'targetField', 'valueField']],
    defaults: { sourceField: 'source', targetField: 'target', valueField: 'amount' },
    notEqual: ['sourceField', 'targetField']
  },
  chord: {
    groups: [['sourceField', 'targetField', 'valueField']],
    defaults: { sourceField: 'source', targetField: 'target', valueField: 'amount' }
  },
  // The relationship view can read nodes out of a graph response (format=agtype) instead of an edge list.
  graph: {
    groups: [['sourceField', 'targetField']],
    defaults: { sourceField: 'source', targetField: 'target' },
    dropped: p => text(p.format) === 'agtype'
  },

  // Value tiles: without the value field every row is unusable.
  boxplot: { groups: [['valueField']], defaults: { valueField: 'duration' } },
  histogram: { groups: [['valueField']], defaults: { valueField: 'amount' } },
  sparkline: { groups: [['valueField']], defaults: { valueField: 'value' } },
  wordcloud: { groups: [['textField']], defaults: { textField: 'term' } },
  treemap: {
    groups: [['labelField', 'valueField']],
    defaults: { labelField: 'name', valueField: 'value' }
  },
  waterfall: {
    groups: [['labelField', 'valueField']],
    defaults: { labelField: 'step', valueField: 'value' }
  },
  heatmap: {
    groups: [['xField', 'yField', 'valueField']],
    defaults: { xField: 'time_window', yField: 'day', valueField: 'amount' }
  },
  scatter: {
    groups: [['xField', 'yField']],
    defaults: { xField: 'amount', yField: 'value' }
  },
  statetimeline: {
    groups: [['entityField', 'stateField', 'timeField']],
    defaults: { entityField: 'ticket_id', stateField: 'status', timeField: 'timestamp' }
  },
  geomap: {
    groups: [['latField', 'lonField']],
    defaults: { latField: 'lat', lonField: 'lon' }
  },
  tree: {
    groups: [['idField', 'parentField']],
    defaults: { idField: 'id', parentField: 'parent_id' }
  },
  radar: {
    groups: [['axisField', 'valueFields']],
    defaults: { axisField: 'feature', valueFields: 'product_a,product_b' },
    listen: ['valueFields']
  },
  parcoords: {
    groups: [['valueFields']],
    defaults: { valueFields: 'value,amount,age_days,count' },
    listen: ['valueFields']
  },

  // Without a default: these modules say "fields missing" themselves at runtime.
  confusion: {
    groups: [['labelField', 'scoreField'], ['tpField', 'fpField', 'fnField', 'tnField']]
  },
  roc: { groups: [['labelField', 'scoreField'], ['fprField', 'tprField']] },
  // The funnel takes fixed stages when any are configured; only otherwise does it read label and value from the rows.
  funnel: {
    groups: [['labelField', 'valueField']],
    dropped: p => text(p.stages) !== undefined
  }
};

/** The field names behind a property - the configured one or the default. */
export const fieldNames = (need: FieldNeed, props: Record<string, unknown>, name: string): string[] => {
  const raw = text(props[name]) ?? need.defaults?.[name];
  if (!raw) return [];
  if (!need.listen?.includes(name)) return [raw];
  return raw.split(',').map(s => s.trim()).filter(s => s.length > 0);
};
