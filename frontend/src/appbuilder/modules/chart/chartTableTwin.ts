import type { TFunc } from '../../../utils/translateFunction';
import { parseFormatSpec } from '../../viz/seriesFormat';
import type { GetChartMarksOptions } from './chartMarksOptions';

type TableTwinInput = Pick<
  GetChartMarksOptions,
  'isPie' | 'pieData' | 'effX' | 'pieValueKey' | 'seriesDefs' | 'y2Defs' | 'bandDefs' | 'thresholdDefs' | 'eventInfo'
> & {
  t: TFunc;
  plotData: Record<string, any>[];
  formatText: (key: string) => string | undefined;
  rightAxisLabel: (label: string) => string;
};

/** The chart's table twin: the same values as columns, also the relief for series tones below 3:1 contrast. */
export function chartTableTwin({
  t,
  isPie,
  pieData,
  effX,
  pieValueKey,
  seriesDefs,
  y2Defs,
  bandDefs,
  thresholdDefs,
  eventInfo,
  plotData,
  formatText,
  rightAxisLabel
}: TableTwinInput) {
  const tableFormat = (key: string): string => {
    const spec = parseFormatSpec(formatText(key));
    return spec && ['integer', 'percent', 'percent_raw', 'compact', 'delta', 'date', 'datetime', 'time'].includes(spec.kind) ? spec.kind : 'decimal';
  };
  const eventLabel = t('widget.chart.eventColumn', { defaultValue: 'Event' });
  const EVENT_KEY = '__event__';

  const tableColumns = isPie
    ? [
        { key: 'name', label: String(effX), align: 'left' as const },
        { key: 'value', label: String(pieValueKey || t('widget.value', { defaultValue: 'Value' })), format: 'decimal' }
      ]
    : [
        { key: effX, label: String(effX), align: 'left' as const },
        ...seriesDefs.map(s => ({ key: s.key, label: s.label, format: tableFormat(s.key) })),
        ...y2Defs.map(s => ({ key: s.key, label: rightAxisLabel(s.label), format: tableFormat(s.key) })),
        ...bandDefs.flatMap(b => [
          { key: b.low, label: `${b.name} ↓`, format: b.series ? tableFormat(b.series) : 'decimal' },
          { key: b.high, label: `${b.name} ↑`, format: b.series ? tableFormat(b.series) : 'decimal' }
        ]),
        ...thresholdDefs.map(d => ({ key: d.field!, label: d.name, format: 'decimal' })),
        ...(eventInfo.marks.length > 0 ? [{ key: EVENT_KEY, label: eventLabel, align: 'left' as const }] : [])
      ];
  const tableRows = isPie
    ? pieData
    : eventInfo.marks.length === 0
      ? plotData
      : plotData.map(r => {
          const hit = eventInfo.marks.filter(m => String(m.x) === String(r?.[effX]) || (m.x2 !== undefined && String(m.x2) === String(r?.[effX])));
          return hit.length ? { ...r, [EVENT_KEY]: hit.flatMap(m => m.labels).join(', ') } : r;
        });
  return { tableColumns, tableRows };
}
