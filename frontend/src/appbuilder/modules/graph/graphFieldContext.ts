import type { TFunc } from '../../../utils/translateFunction';
import { FieldItem } from '../../components/props';
import { knownIconKeys } from '../../icons/iconLibrary';
import { graphStyleName } from './graphPresets';
import { toolbarMode } from './GraphControls';
import type { ComponentPropertiesProps } from '../registry';

/** Shared helpers of the graph property sections: option lists and predicates over the current property values. */
export function graphFieldContext(t: TFunc, set: (key: string, value: unknown) => void, component: ComponentPropertiesProps['component']) {
  const iconKeys = knownIconKeys();
  const edges = (v: Record<string, any>) => (v.format || 'edges') === 'edges';
  // Unset: icons are on in the styles outline, solid and card (a glyph per node), off in classic
  const iconsValueOn = (value: unknown, style: unknown) =>
    value === undefined || value === null || value === '' ? graphStyleName(style) !== 'classic' : value === 'on' || value === true || value === 'true';
  const iconsOn = (v: Record<string, any>) => iconsValueOn(v.nodeIcons, v.graphStyle);
  const shapes = [
    { value: 'edges', label: t('props.graph.shapeEdgeList', { defaultValue: 'Edge list (source/target per row)' }) },
    { value: 'agtype', label: t('props.graph.shapeAgtype', { defaultValue: 'AGE / agtype (nodes and edges as objects)' }) }
  ];
  const formats = [
    { value: 'text', label: t('props.graph.formatText', { defaultValue: 'Text as delivered' }) },
    { value: 'number', label: t('props.graph.formatNumber', { defaultValue: 'Number' }) },
    { value: 'integer', label: t('props.graph.formatInteger', { defaultValue: 'Whole number' }) },
    { value: 'currency', label: t('props.graph.formatCurrency', { defaultValue: 'Amount (currency)' }) },
    { value: 'compact', label: t('props.graph.formatCompact', { defaultValue: 'Compact (12K)' }) },
    { value: 'percent', label: t('props.graph.formatPercent', { defaultValue: 'Percent (0..1)' }) },
    { value: 'date', label: t('props.graph.formatDate', { defaultValue: 'Date' }) },
    { value: 'datetime', label: t('props.graph.formatDateTime', { defaultValue: 'Date and time' }) }
  ];
  const sidePair = (sourceKey: string, targetKey: string, what: string, placeholder: string): FieldItem => ({
    kind: 'row',
    items: [
      { key: sourceKey, label: t('props.graph.sourceSide', { defaultValue: '{{what}} of the source', what }), placeholder },
      { key: targetKey, label: t('props.graph.targetSide', { defaultValue: '{{what}} of the target', what }), placeholder }
    ]
  });

  const tipColumns = (withTarget: boolean) => [
    { key: 'field', label: t('props.graph.tipField', { defaultValue: 'Column' }), type: 'field' as const },
    ...(withTarget
      ? [{ key: 'targetField', label: t('props.graph.tipTargetField', { defaultValue: 'Column for target nodes' }), type: 'field' as const, omitEmpty: true }]
      : []),
    { key: 'label', label: t('props.graph.tipLabel', { defaultValue: 'Label (t: key allowed)' }), omitEmpty: true },
    { key: 'format', label: t('props.graph.tipFormat', { defaultValue: 'Format' }), type: 'select' as const, options: formats, omitEmpty: true },
    { key: 'currency', label: t('props.graph.tipCurrency', { defaultValue: 'Currency (ISO code or column)' }), omitEmpty: true }
  ];
  const fullToolbar = (v: Record<string, any>) => toolbarMode(v.toolbar, v.controlPanel) === 'full';
  return { t, set, component, iconKeys, edges, iconsValueOn, iconsOn, shapes, formats, sidePair, tipColumns, fullToolbar };
}

export type GraphFieldContext = ReturnType<typeof graphFieldContext>;
