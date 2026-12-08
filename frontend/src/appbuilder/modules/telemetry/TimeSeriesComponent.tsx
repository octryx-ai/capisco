import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { useVizTheme } from '../../viz';
import { TimeSeriesChart, useWidth } from './TimeSeriesChart';
import { SeriesLegend } from './SeriesLegend';
import { legendClick, parseThresholds, toSeries } from './seriesModel';
import type { Unit } from './timeScale';
import { useSeriesData } from './useSeriesData';
import { useTimeWindow } from './useTimeWindow';
import { PanelHead } from './PanelHead';
import './telemetry.css';

/**
 * A time series panel over a telemetry page query (metrics, or rates from traces): follows the page's time range,
 * zooms the page by dragging, shares its crosshair with every chart of the page.
 */
export const TimeSeriesComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const theme = useVizTheme(p.palette);
  const tw = useTimeWindow(String(p.defaultRange || '-1h'));
  const [box, width] = useWidth();
  const data = useSeriesData(p.queryName, tw, width);
  const fields = { time: String(p.timeField || 'time'), series: String(p.seriesField || 'series'), value: String(p.valueField || 'value') };
  const { series, times } = useMemo(() => toSeries(data.rows, fields, theme.categorical),
    [data.rows, fields.time, fields.series, fields.value, theme.categorical]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const unit = (String(p.unit || 'short') as Unit);
  const decimals = p.decimals === '' || p.decimals === undefined ? undefined : Number(p.decimals);
  const legend = String(p.legend || 'list');
  const title = component.content ? resolveI18n(String(component.content)) : '';

  if (!data.ready) {
    return editMode ? <p className="apb-tel-status" style={{ padding: 8 }}>
      {t('widget.timeseries.choose', { defaultValue: 'Choose a page query of a telemetry provider (metrics, or traces with view rates).' })}</p> : null;
  }
  const shown = series.filter((s) => !hidden.has(s.key));
  return (
    <section className="apb-tel apb-tel-panel" aria-label={title || t('widget.timeseries.label', { defaultValue: 'Time series' })}>
      <PanelHead title={title} tw={tw} loading={data.loading} onReload={data.reload} />
      {data.error && <div className="apb-tel-error" role="alert">{data.error}</div>}
      <div ref={box} className="apb-tel-chart-box">
        <TimeSeriesChart id={component.id} series={shown} times={times} from={data.win.from} to={data.win.to} stepMs={data.stepMs}
          display={(p.display || 'line') as 'line' | 'area' | 'bars'} stacked={p.stacked === true || p.stacked === 'true'} unit={unit}
          decimals={decimals} height={Math.max(120, Number(p.chartHeight) || 220)} thresholds={parseThresholds(p.thresholds)}
          onZoom={editMode ? undefined : tw.zoom} label={title || 'Time series'} />
        {!data.loading && !series.length && !data.error && (
          <p className="apb-tel-empty">{t('widget.timeseries.noData', { defaultValue: 'No data in this time range.' })}</p>
        )}
      </div>
      {legend !== 'hidden' && series.length > 0 && (
        <SeriesLegend series={series} hidden={hidden} mode={legend === 'table' ? 'table' : 'list'} unit={unit} decimals={decimals}
          onClick={(key, toggle) => setHidden(legendClick(hidden, series.map((s) => s.key), key, toggle))} />
      )}
    </section>
  );
};
