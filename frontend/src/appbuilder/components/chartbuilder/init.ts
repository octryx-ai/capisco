import { useAppBuilderStore } from '../../store';
import type { ContainerComponent } from '../../types';
import type { BuilderState } from './state';
import { emptyState, newKey, typeForWidget, typeInfo } from './state';
import { parseSpec } from './spec';
import { builderCrossFilter, startQueryName } from './apply';
import { managedLine, referenceLinesOf } from './widgetProps';

/**
 * The builder state a widget opens with - shared by the chart builder window and the widget editor
 * (components/widgeteditor), so both read a widget the same way.
 */

/** Widget properties the look / axes settings manage, taken over from the widget when the editor opens. */
export const LOOK_KEYS = [
  'xAxisLabel',
  'yAxisLabel',
  'y2AxisLabel',
  'showLegend',
  'showGrid',
  'chartHeight',
  'lineInterpolation',
  'colors',
  'yScale',
  'yMin',
  'yMax',
  'orientation',
  'stackMode',
  'valueLabels',
  'zoom',
  'exportMenu',
  'colorScheme',
  'pieVariant',
  'xLabelAngle',
  'tooltipTotal'
];

/** A chart that is new to the builder starts with these; a rebuilt one keeps what it has. */
export const NEW_CHART_LOOK: Record<string, string> = { exportMenu: 'true', colorScheme: 'stable' };

/** The widget's plain y lines become the builder's thresholds (the others stay on the widget, widgetProps.ts). */
const thresholdsOf = (raw: unknown): BuilderState['thresholds'] =>
  referenceLinesOf(raw)
    .filter(managedLine)
    .map((r: any) => ({ key: newKey('t'), value: String(r.value), label: r.label ? String(r.label) : undefined, tone: r.tone }));

export const initialBuilderState = (component: ContainerComponent): BuilderState => {
  const store = useAppBuilderStore.getState();
  const props = (component.properties || {}) as Record<string, any>;
  const type = typeForWidget(component.type, props);
  const current = props.queryName ? store.pageQueries[props.queryName] : undefined;
  const base =
    current?.kind === 'chart' && current.chart
      ? parseSpec(current, type)
      : emptyState(String(current?.datasetId ?? (component as any).dataset ?? ''), type, startQueryName(component, store.pageQueries));
  const fresh = !(current?.kind === 'chart' && current.chart);
  const look: Record<string, string> = fresh && typeInfo(type).widget === 'chart' ? { ...NEW_CHART_LOOK } : {};
  for (const key of LOOK_KEYS) if (props[key] !== undefined && props[key] !== '') look[key] = String(props[key]);
  const y2 = String(props.y2Fields || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  return {
    ...base,
    title: String(component.content || ''),
    look,
    rightAxis: base.metrics.filter(m => y2.includes(m.key)).map(m => m.key),
    thresholds: thresholdsOf(props.referenceLines),
    // a new chart drills into its rows on click (every chart query can); a rebuilt one keeps its choice
    interaction: {
      ...base.interaction,
      pointClick:
        props.pointClick === 'select' || props.pointClick === 'drill' || props.pointClick === 'crossfilter'
          ? props.pointClick
          : // a new chart on a cross-filtering page filters the page (Alt+click shows the rows), elsewhere it drills
            fresh && !props.pointClick
            ? store.settings?.crossFilter === 'on'
              ? 'crossfilter'
              : 'drill'
            : '',
      crossFilter: builderCrossFilter(props)
    }
  };
};
