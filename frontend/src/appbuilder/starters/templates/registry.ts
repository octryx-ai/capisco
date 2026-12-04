import type { Grain } from '../../chartquery/types';
import type { BuilderTypeId } from '../../components/chartbuilder/state';

/**
 * Start templates are data: a filled chart description whose few questions the user answers while seeing the tiles
 * live. A new template is one more TEMPLATES entry with t: keys and English defaults.
 */

/** A question a template asks. One answer serves every selected template that asks the same question. */
export type SlotId = 'measures' | 'measure' | 'time' | 'category' | 'grain' | 'compare';

export interface Text {
  key: string;
  text: string;
}

export interface SlotDef {
  id: SlotId;
  label: Text;
  hint?: Text;
}

export const SLOTS: Record<SlotId, SlotDef> = {
  measures: {
    id: 'measures',
    label: { key: 'starters.slot.measures', text: 'What to count?' },
    hint: { key: 'starters.slot.measuresHint', text: 'Up to four key figures, one tile each.' }
  },
  measure: { id: 'measure', label: { key: 'starters.slot.measure', text: 'What to count?' } },
  time: { id: 'time', label: { key: 'starters.slot.time', text: 'Which time field?' } },
  category: { id: 'category', label: { key: 'starters.slot.category', text: 'By which field?' } },
  grain: { id: 'grain', label: { key: 'starters.slot.grain', text: 'How fine along the time?' } },
  compare: { id: 'compare', label: { key: 'starters.slot.compare', text: 'Compare with' } }
};

/** The order the questions are asked in, whatever the order of the selected templates. */
export const SLOT_ORDER: SlotId[] = ['measures', 'measure', 'time', 'category', 'grain', 'compare'];

/** The earlier periods a key figure is compared with (analysis.comparison offsets). */
export const COMPARE_OPTIONS: Array<{ value: string; label: Text }> = [
  { value: '1 day', label: { key: 'starters.compare.day', text: 'the day before' } },
  { value: '1 week', label: { key: 'starters.compare.week', text: 'the week before' } },
  { value: '1 month', label: { key: 'starters.compare.month', text: 'the month before' } },
  { value: '1 year', label: { key: 'starters.compare.year', text: 'the year before' } }
];

export const GRAIN_OPTIONS: Array<{ value: Grain; label: Text }> = [
  { value: 'hour', label: { key: 'starters.grain.hour', text: 'per hour' } },
  { value: 'day', label: { key: 'starters.grain.day', text: 'per day' } },
  { value: 'week', label: { key: 'starters.grain.week', text: 'per week' } },
  { value: 'month', label: { key: 'starters.grain.month', text: 'per month' } }
];

/** One tile a template adds. The fields name answers (slots), never columns: the template fits any dataset. */
export interface TileRecipe {
  type: BuilderTypeId;
  /** one tile per chosen key figure (the KPI row) */
  perMeasure?: boolean;
  /** width in columns of 12; a per-measure tile shares 12 between the tiles */
  span: number;
  /** what runs along the axis */
  x?: 'time' | 'category';
  /** one series per value of the category */
  split?: boolean;
  /** only the largest N (seriesLimit) */
  topN?: { count: number; rest: 'other' | 'drop'; otherLabel?: Text };
  /** largest first */
  sortByMetric?: boolean;
  /** compare with an earlier period: the answer of the "compare" question, or a fixed offset */
  comparison?: 'answer' | string;
  /** the usual band of the last weeks (analysis.band) */
  band?: { weeks: number; stat: 'minmax' };
  /** widget look (properties as the display pane writes them) */
  look?: Record<string, string>;
  /** the tile's title; {{measure}}, {{category}}, {{grain}} are the answers' names. Empty: the key figure names itself. */
  title?: Text;
}

export interface TemplateDef {
  id: string;
  name: Text;
  description: Text;
  /** the small drawing on the card (TemplateSketch) */
  sketch: 'kpi' | 'trend' | 'top' | 'share' | 'stack';
  slots: SlotId[];
  tiles: TileRecipe[];
  /** offered pre-selected for a new page */
  pageDefault?: boolean;
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'kpiRow',
    name: { key: 'starters.template.kpiRow.name', text: 'Key figures' },
    description: { key: 'starters.template.kpiRow.description', text: '3–4 key figures side by side, each with the change against the period before.' },
    sketch: 'kpi',
    slots: ['measures', 'time', 'compare'],
    tiles: [{ type: 'bignumber', perMeasure: true, span: 3, comparison: 'answer' }],
    pageDefault: true
  },
  {
    id: 'trend',
    name: { key: 'starters.template.trend.name', text: 'Trend with last week' },
    description: {
      key: 'starters.template.trend.description',
      text: 'A line over time, last week dashed beside it and the usual band of the last four weeks.'
    },
    sketch: 'trend',
    slots: ['measure', 'time', 'grain'],
    tiles: [
      {
        type: 'line',
        span: 12,
        x: 'time',
        comparison: '1 week',
        band: { weeks: 4, stat: 'minmax' },
        title: { key: 'starters.title.trend', text: '{{measure}} {{grain}}' }
      }
    ],
    pageDefault: true
  },
  {
    id: 'topN',
    name: { key: 'starters.template.topN.name', text: 'Top 10 list' },
    description: { key: 'starters.template.topN.description', text: 'The ten largest values of a field, largest first.' },
    sketch: 'top',
    slots: ['measure', 'category', 'time'],
    tiles: [
      {
        type: 'table',
        span: 6,
        x: 'category',
        topN: { count: 10, rest: 'drop' },
        sortByMetric: true,
        title: { key: 'starters.title.topN', text: 'Top 10 {{category}} by {{measure}}' }
      }
    ],
    pageDefault: true
  },
  {
    id: 'distribution',
    name: { key: 'starters.template.distribution.name', text: 'Distribution' },
    description: {
      key: 'starters.template.distribution.description',
      text: 'How the total splits over the values of a field - the eight largest, the rest together.'
    },
    sketch: 'share',
    slots: ['measure', 'category', 'time'],
    tiles: [
      {
        type: 'pie',
        span: 6,
        x: 'category',
        topN: { count: 8, rest: 'other', otherLabel: { key: 'starters.other', text: 'Other' } },
        look: { pieVariant: 'donut' },
        title: { key: 'starters.title.distribution', text: '{{measure}} by {{category}}' }
      }
    ],
    pageDefault: true
  },
  {
    id: 'breakdown',
    name: { key: 'starters.template.breakdown.name', text: 'Breakdown over time' },
    description: {
      key: 'starters.template.breakdown.description',
      text: 'Stacked bars over time, one colour per value of a field (the five largest, the rest together).'
    },
    sketch: 'stack',
    slots: ['measure', 'category', 'time', 'grain'],
    tiles: [
      {
        type: 'barStacked',
        span: 12,
        x: 'time',
        split: true,
        topN: { count: 5, rest: 'other', otherLabel: { key: 'starters.other', text: 'Other' } },
        title: { key: 'starters.title.breakdown', text: '{{measure}} by {{category}}, {{grain}}' }
      }
    ]
  }
];

export const templateById = (id: string): TemplateDef | undefined => TEMPLATES.find(t => t.id === id);

/** The questions of a set of templates, each once, in SLOT_ORDER. "measures" covers "measure" (the first key figure). */
export const slotsOf = (templates: TemplateDef[]): SlotId[] => {
  const wanted = new Set(templates.flatMap(t => t.slots));
  if (wanted.has('measures')) wanted.delete('measure');
  return SLOT_ORDER.filter(s => wanted.has(s));
};
