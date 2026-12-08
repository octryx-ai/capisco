import React from 'react';
import { useTranslation } from 'react-i18next';
import { LineChart, Gauge } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, SpecSection, type FieldItem } from '../../components/props';
import { RANGES } from './logModel';
import { unitOptions } from './telemetryProps';

const rangeItem = (t: any): FieldItem => ({
  kind: 'select', key: 'defaultRange', fallback: '-1h', label: t('props.timeseries.defaultRange', { defaultValue: 'Range without a page time range' }),
  options: RANGES.map((r) => ({ value: r.key, label: t(`widget.telemetry.range${r.key}`, { defaultValue: r.label }) }))
});

/** Time series settings: the page query, which columns hold time, series and value, the look and the unit. */
export function TimeSeriesProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const card = { component: p.component, containerId: p.containerId, onUpdateComponent: p.onUpdateComponent };
  const fields: FieldItem[] = [
    { kind: 'row', cols: 3, items: [
      { key: 'timeField', placeholder: 'time', label: t('props.timeseries.timeField', { defaultValue: 'Time column' }) },
      { key: 'seriesField', placeholder: 'series', label: t('props.timeseries.seriesField', { defaultValue: 'Series column' }) },
      { key: 'valueField', placeholder: 'value', label: t('props.timeseries.valueField', { defaultValue: 'Value column' }) }
    ] },
    { kind: 'row', items: [
      { kind: 'select', key: 'display', fallback: 'line', label: t('props.timeseries.display', { defaultValue: 'Draw as' }), options: [
        { value: 'line', label: t('props.timeseries.line', { defaultValue: 'Lines' }) },
        { value: 'area', label: t('props.timeseries.area', { defaultValue: 'Areas' }) },
        { value: 'bars', label: t('props.timeseries.bars', { defaultValue: 'Bars' }) }] },
      { kind: 'toggle', key: 'stacked', boolean: true, label: t('props.timeseries.stacked', { defaultValue: 'Stacked' }) }
    ] },
    { kind: 'row', items: [
      { kind: 'select', key: 'unit', fallback: 'short', label: t('props.timeseries.unit', { defaultValue: 'Unit' }), options: unitOptions(t) },
      { kind: 'number', key: 'decimals', placeholder: 'auto', label: t('props.timeseries.decimals', { defaultValue: 'Decimals' }) }
    ] },
    { kind: 'row', items: [
      { kind: 'select', key: 'legend', fallback: 'list', label: t('props.timeseries.legend', { defaultValue: 'Legend' }), options: [
        { value: 'list', label: t('props.timeseries.legendList', { defaultValue: 'Names' }) },
        { value: 'table', label: t('props.timeseries.legendTable', { defaultValue: 'Table with min, mean, max, last' }) },
        { value: 'hidden', label: t('props.timeseries.legendHidden', { defaultValue: 'Hidden' }) }] },
      { kind: 'number', key: 'chartHeight', placeholder: '220', label: t('props.timeseries.chartHeight', { defaultValue: 'Chart height (px)' }) }
    ] },
    { key: 'thresholds', placeholder: '5:warning, 10:critical', label: t('props.timeseries.thresholds', { defaultValue: 'Thresholds (value:warning or value:critical)' }) },
    rangeItem(t)
  ];
  return (
    <>
      <DataSourceSection id="timeseries.data" {...card} datasets={p.datasets} ownQuery={false}
        labels={{ pageQueryHint: t('props.timeseries.queryHint', { defaultValue: 'A page query of telemetry.metrics (view series) or telemetry.traces (view rates).' }) }} />
      <SpecSection id="timeseries.view" defaultOpen titleSlot icon={<LineChart />} title={t('props.timeseries.section', { defaultValue: 'Chart' })}
        items={fields} {...card} summary={(v) => [v.display || 'line', v.valueField || 'value', v.unit || 'short'].join(' · ')} />
    </>
  );
}

/** Stat settings: the value (a column, or "a/b" for a share in percent), how it is reduced, unit and thresholds. */
export function StatProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const card = { component: p.component, containerId: p.containerId, onUpdateComponent: p.onUpdateComponent };
  const fields: FieldItem[] = [
    { key: 'valueField', placeholder: 'calls  or  errors/calls', label: t('props.telemetrystat.valueField', { defaultValue: 'Value column (a/b = share of two sums in %)' }) },
    { kind: 'row', items: [
      { kind: 'select', key: 'reduce', fallback: 'avg', label: t('props.telemetrystat.reduce', { defaultValue: 'Over the range' }), options: [
        { value: 'avg', label: t('props.telemetrystat.avg', { defaultValue: 'Mean' }) }, { value: 'sum', label: t('props.telemetrystat.sum', { defaultValue: 'Total' }) },
        { value: 'max', label: t('props.telemetrystat.max', { defaultValue: 'Highest' }) }, { value: 'min', label: t('props.telemetrystat.min', { defaultValue: 'Lowest' }) },
        { value: 'last', label: t('props.telemetrystat.last', { defaultValue: 'Last' }) }] },
      { kind: 'select', key: 'unit', fallback: 'short', label: t('props.timeseries.unit', { defaultValue: 'Unit' }), options: unitOptions(t) }
    ] },
    { kind: 'row', items: [
      { kind: 'number', key: 'decimals', placeholder: 'auto', label: t('props.timeseries.decimals', { defaultValue: 'Decimals' }) },
      { key: 'thresholds', placeholder: '1:warning, 5:critical', label: t('props.timeseries.thresholds', { defaultValue: 'Thresholds (value:warning or value:critical)' }) }
    ] },
    { key: 'caption', placeholder: 'all services', label: t('props.telemetrystat.caption', { defaultValue: 'Caption (optional)' }) },
    rangeItem(t)
  ];
  return (
    <>
      <DataSourceSection id="telemetrystat.data" {...card} datasets={p.datasets} ownQuery={false}
        labels={{ pageQueryHint: t('props.telemetrystat.queryHint', { defaultValue: 'A page query of a telemetry provider with a time column.' }) }} />
      <SpecSection id="telemetrystat.view" defaultOpen titleSlot icon={<Gauge />} title={t('props.telemetrystat.section', { defaultValue: 'Value' })}
        items={fields} {...card} summary={(v) => [v.valueField || 'value', v.reduce || 'avg'].join(' · ')} />
    </>
  );
}
